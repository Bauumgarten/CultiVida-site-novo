import { type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { resolveRequestId, secureJsonResponse } from "@/lib/security/session";
import { stripNonDigits } from "@/lib/validators/cpf-cnpj";
import { cacheGetJson, cacheSetJson } from "@/server/infra/redis";

interface ViaCepRawResponse {
  cep?: string;
  logradouro?: string;
  complemento?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  ibge?: string;
  erro?: boolean | string;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ cep: string }> }
) {
  const requestId = resolveRequestId(request);
  const ip = extractClientIp(request.headers);
  const rl = checkRateLimit({
    key: `cep:${ip}`,
    limit: 30,
    windowMs: 60_000,
  });

  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Muitas consultas de CEP. Aguarde alguns segundos." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) }, requestId }
    );
  }

  const { cep: rawCep } = await context.params;
  const cleanCep = stripNonDigits(rawCep);

  if (!/^\d{8}$/.test(cleanCep)) {
    return secureJsonResponse(
      { error: "Informe um CEP válido com 8 dígitos." },
      { status: 400, requestId }
    );
  }

  const cacheKey = `viacep:${cleanCep}`;
  const cached = await cacheGetJson<Record<string, string>>(cacheKey);
  if (cached) {
    return secureJsonResponse(cached, { requestId });
  }

  try {
    const env = getServerEnv();
    const res = await fetch(`${env.VIACEP_BASE_URL}/${cleanCep}/json/`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5_000),
    });

    if (!res.ok) {
      return secureJsonResponse(
        { error: "Serviço de CEP indisponível no momento. Preencha manualmente." },
        { status: 502, requestId }
      );
    }

    const data = (await res.json()) as ViaCepRawResponse;
    if (data.erro === true || data.erro === "true" || !data.localidade || !data.uf) {
      return secureJsonResponse(
        { error: "CEP não encontrado. Verifique os dígitos ou preencha manualmente." },
        { status: 404, requestId }
      );
    }

    const normalized = {
      cep: cleanCep,
      street: data.logradouro?.trim() ?? "",
      complement: data.complemento?.trim() ?? "",
      neighborhood: data.bairro?.trim() ?? "",
      city: data.localidade.trim(),
      state: data.uf.trim().toUpperCase(),
      ibgeCode: data.ibge?.trim() ?? "",
    };

    await cacheSetJson(cacheKey, normalized, 86_400);
    return secureJsonResponse(normalized, { requestId });
  } catch {
    return secureJsonResponse(
      { error: "Tempo esgotado ao consultar ViaCEP. Você pode preencher manualmente." },
      { status: 504, requestId }
    );
  }
}
