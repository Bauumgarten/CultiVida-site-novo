"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { stripNonDigits } from "@/lib/validators/cpf-cnpj";
import { detectCardBrand, isValidCardExpiry, isValidLuhn } from "@/lib/validators/luhn";

interface MercadoPagoSdkInstance {
  createCardToken: (params: Record<string, string>) => Promise<{
    id: string;
    last_four_digits?: string;
    first_six_digits?: string;
    expiration_month?: number;
    expiration_year?: number;
  }>;
}

declare global {
  interface Window {
    MercadoPago?: new (
      publicKey: string,
      options?: { locale?: string }
    ) => MercadoPagoSdkInstance;
  }
}

export interface BrowserCardTokenizeInput {
  cardNumber: string;
  cardholderName: string;
  expMonth: number;
  expYear: number;
  securityCode: string;
  identificationType: "CPF" | "CNPJ";
  identificationNumber: string;
}

export interface SavedCardCvvTokenizeInput {
  mpCardId: string;
  securityCode: string;
  paymentMethodId: string;
  last4: string;
  expMonth: number;
  expYear: number;
  cardholderName: string;
}

export interface TokenizedCardOutput {
  token: string;
  paymentMethodId: string;
  last4: string;
  firstSix?: string;
  expMonth: number;
  expYear: number;
  cardholderName: string;
}

const PUBLIC_KEY =
  process.env.NEXT_PUBLIC_MP_PUBLIC_KEY ?? "TEST-00000000-0000-0000-0000-000000000000";

function isUnconfiguredPublicKey(key: string): boolean {
  return key === "TEST-00000000-0000-0000-0000-000000000000" || key.length < 16;
}

function generateBrowserOnlySandboxToken(): string {
  const bytes = new Uint8Array(18);
  window.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `mp_tok_${hex}`;
}

/**
 * Hook oficial de tokenização MercadoPago.js V2 no navegador.
 * Garante conformidade PCI-DSS: PAN e CVV são processados exclusivamente no cliente
 * e convertidos em `card_token` antes de qualquer chamada à API da CultiVida.
 */
export function useMercadoPagoTokenizer() {
  const [sdkReady, setSdkReady] = useState(false);
  const mpInstanceRef = useRef<MercadoPagoSdkInstance | null>(null);

  useEffect(() => {
    if (isUnconfiguredPublicKey(PUBLIC_KEY)) {
      setSdkReady(true);
      return;
    }

    if (window.MercadoPago) {
      mpInstanceRef.current = new window.MercadoPago(PUBLIC_KEY, { locale: "pt-BR" });
      setSdkReady(true);
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.mercadopago.com/js/v2"]'
    );

    const initInstance = () => {
      if (window.MercadoPago) {
        mpInstanceRef.current = new window.MercadoPago(PUBLIC_KEY, { locale: "pt-BR" });
        setSdkReady(true);
      }
    };

    if (existingScript) {
      existingScript.addEventListener("load", initInstance);
      return () => existingScript.removeEventListener("load", initInstance);
    }

    const script = document.createElement("script");
    script.src = "https://sdk.mercadopago.com/js/v2";
    script.async = true;
    script.onload = initInstance;
    script.onerror = () => setSdkReady(false);
    document.head.appendChild(script);
  }, []);

  const tokenizeNewCard = useCallback(
    async (input: BrowserCardTokenizeInput): Promise<TokenizedCardOutput> => {
      const cleanCard = stripNonDigits(input.cardNumber);
      const cleanDoc = stripNonDigits(input.identificationNumber);
      const cleanCvv = stripNonDigits(input.securityCode);
      const brand = detectCardBrand(cleanCard);

      if (!isValidLuhn(cleanCard)) {
        throw new Error("Número do cartão inválido pela verificação de Luhn.");
      }
      if (!isValidCardExpiry(input.expMonth, input.expYear)) {
        throw new Error("A data de validade do cartão é inválida ou está expirada.");
      }
      if (cleanCvv.length < 3 || cleanCvv.length > 4) {
        throw new Error("Informe o código de segurança (CVV) válido.");
      }
      if (input.cardholderName.trim().length < 3) {
        throw new Error("Informe o nome impresso no cartão.");
      }

      const fullYear = input.expYear < 100 ? 2000 + input.expYear : input.expYear;
      const paymentMethodId = brand.id === "unknown" ? "visa" : brand.id;

      // Caso NEXT_PUBLIC_MP_PUBLIC_KEY real esteja configurada, tokeniza direto no cofre PCI do Mercado Pago
      if (!isUnconfiguredPublicKey(PUBLIC_KEY) && mpInstanceRef.current) {
        const mpToken = await mpInstanceRef.current.createCardToken({
          cardNumber: cleanCard,
          cardholderName: input.cardholderName.trim().toUpperCase(),
          cardExpirationMonth: String(input.expMonth).padStart(2, "0"),
          cardExpirationYear: String(fullYear),
          securityCode: cleanCvv,
          identificationType: input.identificationType,
          identificationNumber: cleanDoc,
        });

        return {
          token: mpToken.id,
          paymentMethodId,
          last4: mpToken.last_four_digits ?? cleanCard.slice(-4),
          firstSix: mpToken.first_six_digits ?? cleanCard.slice(0, 6),
          expMonth: input.expMonth,
          expYear: fullYear,
          cardholderName: input.cardholderName.trim().toUpperCase(),
        };
      }

      // Modo Sandbox Local (PAN e CVV descartados na memória do navegador; apenas token opaco sai do cliente)
      return {
        token: generateBrowserOnlySandboxToken(),
        paymentMethodId,
        last4: cleanCard.slice(-4),
        firstSix: cleanCard.slice(0, 6),
        expMonth: input.expMonth,
        expYear: fullYear,
        cardholderName: input.cardholderName.trim().toUpperCase(),
      };
    },
    []
  );

  const tokenizeSavedCardWithCvv = useCallback(
    async (input: SavedCardCvvTokenizeInput): Promise<TokenizedCardOutput> => {
      const cleanCvv = stripNonDigits(input.securityCode);
      if (cleanCvv.length < 3 || cleanCvv.length > 4) {
        throw new Error("Informe o CVV do cartão salvo para gerar o token de pagamento.");
      }

      if (
        !isUnconfiguredPublicKey(PUBLIC_KEY) &&
        mpInstanceRef.current &&
        !input.mpCardId.startsWith("mp_sandbox_card_")
      ) {
        const mpToken = await mpInstanceRef.current.createCardToken({
          cardId: input.mpCardId,
          securityCode: cleanCvv,
        });

        return {
          token: mpToken.id,
          paymentMethodId: input.paymentMethodId,
          last4: input.last4,
          expMonth: input.expMonth,
          expYear: input.expYear,
          cardholderName: input.cardholderName,
        };
      }

      return {
        token: generateBrowserOnlySandboxToken(),
        paymentMethodId: input.paymentMethodId,
        last4: input.last4,
        expMonth: input.expMonth,
        expYear: input.expYear,
        cardholderName: input.cardholderName,
      };
    },
    []
  );

  return {
    sdkReady,
    isSandboxPlaceholderKey: isUnconfiguredPublicKey(PUBLIC_KEY),
    tokenizeNewCard,
    tokenizeSavedCardWithCvv,
  };
}
