"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { PasswordStrengthMeter } from "@/components/ui/PasswordStrengthMeter";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useToast } from "@/hooks/useToast";
import {
  formatCep,
  formatCpfOrCnpj,
  formatPhoneBR,
  isAdultBirthDate,
  parseAndValidateDocument,
  stripNonDigits,
} from "@/lib/validators/cpf-cnpj";
import { evaluatePasswordStrength } from "@/lib/validators/password";

const registerFormUiSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(5, "Informe seu nome completo.")
    .refine((v) => v.split(/\s+/).length >= 2, "Informe nome e sobrenome."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  documentNumber: z
    .string()
    .refine((v) => parseAndValidateDocument(v).valid, "CPF ou CNPJ inválido (dígitos verificadores)."),
  phone: z
    .string()
    .refine((v) => /^[1-9]{2}9?\d{8}$/.test(stripNonDigits(v)), "Telefone com DDD inválido."),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe sua data de nascimento.")
    .refine((v) => isAdultBirthDate(v), "Necessário ter no mínimo 18 anos."),
  password: z
    .string()
    .min(10, "Mínimo de 10 caracteres.")
    .refine(
      (v) => evaluatePasswordStrength(v).isCompliant,
      "A senha precisa atender todos os critérios de segurança."
    ),
  cep: z
    .string()
    .refine((v) => /^\d{8}$/.test(stripNonDigits(v)), "Informe um CEP com 8 dígitos."),
  street: z.string().trim().min(3, "Informe o logradouro."),
  number: z.string().trim().min(1, "Informe o número."),
  complement: z.string().trim().optional(),
  neighborhood: z.string().trim().min(2, "Informe o bairro."),
  city: z.string().trim().min(2, "Informe a cidade."),
  state: z.string().trim().length(2, "UF com 2 letras."),
  ibgeCode: z.string().optional(),
  acceptTerms: z.boolean().refine((v) => v === true, {
    message: "Aceite os Termos e a Política de Privacidade (LGPD) para prosseguir.",
  }),
  marketingOptIn: z.boolean(),
});

type RegisterFormUiValues = z.infer<typeof registerFormUiSchema>;

export default function CadastroPage() {
  const router = useRouter();
  const { invalidateSession } = useAuthSession();
  const { notify } = useToast();

  const [showPassword, setShowPassword] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormUiValues>({
    resolver: zodResolver(registerFormUiSchema),
    defaultValues: {
      fullName: "",
      email: "",
      documentNumber: "",
      phone: "",
      birthDate: "",
      password: "",
      cep: "",
      street: "",
      number: "",
      complement: "",
      neighborhood: "",
      city: "",
      state: "",
      ibgeCode: "",
      acceptTerms: false,
      marketingOptIn: false,
    },
  });

  const watchedPassword = watch("password") ?? "";
  const watchedDoc = watch("documentNumber") ?? "";
  const docValidInfo = parseAndValidateDocument(watchedDoc);

  const handleLookupCep = async (rawCep: string) => {
    const clean = stripNonDigits(rawCep);
    if (clean.length !== 8) return;

    setCepLoading(true);
    try {
      const res = await fetch(`/api/cep/${clean}`);
      const data = (await res.json()) as {
        street?: string;
        complement?: string;
        neighborhood?: string;
        city?: string;
        state?: string;
        ibgeCode?: string;
        error?: string;
      };

      if (!res.ok) {
        notify({
          title: "Aviso sobre o CEP",
          description: data.error ?? "Você pode preencher os campos manualmente.",
          tone: "info",
        });
        return;
      }

      if (data.street) setValue("street", data.street, { shouldValidate: true });
      if (data.neighborhood) setValue("neighborhood", data.neighborhood, { shouldValidate: true });
      if (data.city) setValue("city", data.city, { shouldValidate: true });
      if (data.state) setValue("state", data.state, { shouldValidate: true });
      if (data.ibgeCode) setValue("ibgeCode", data.ibgeCode);
      notify({
        title: "Endereço localizado via ViaCEP",
        description: `${data.city ?? ""} - ${data.state ?? ""}. Informe o número da residência.`,
        tone: "success",
      });
    } catch {
      // Permite ajuste manual livre
    } finally {
      setCepLoading(false);
    }
  };

  const onSubmit = async (values: RegisterFormUiValues) => {
    setServerError(null);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: values.fullName,
          email: values.email,
          documentNumber: stripNonDigits(values.documentNumber),
          phone: stripNonDigits(values.phone),
          birthDate: values.birthDate,
          password: values.password,
          address: {
            label: "Principal",
            recipientName: values.fullName,
            cep: stripNonDigits(values.cep),
            street: values.street,
            number: values.number,
            complement: values.complement ?? "",
            neighborhood: values.neighborhood,
            city: values.city,
            state: values.state.toUpperCase(),
            ibgeCode: values.ibgeCode ?? "",
            isDefaultShipping: true,
            isDefaultBilling: true,
          },
          acceptTerms: true,
          marketingOptIn: values.marketingOptIn,
        }),
      });

      const data = (await res.json()) as {
        message?: string;
        error?: string;
        devEmailVerificationUrl?: string;
      };

      if (!res.ok) {
        setServerError(data.error ?? "Não foi possível concluir o cadastro.");
        return;
      }

      await invalidateSession();
      notify({
        title: "Bem-vindo(a) à CultiVida!",
        description: "Sua conta segura foi aberta com sucesso.",
        tone: "success",
      });
      router.push("/conta");
    } catch {
      setServerError("Falha de conexão ao enviar cadastro. Verifique se o banco está ativo.");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-cultivida-linen">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <div className="overflow-hidden rounded-[2rem] border border-cultivida-forest/10 bg-white shadow-card">
          {/* Topo Temático */}
          <div className="bg-cultivida-forest px-6 py-8 text-white sm:px-10">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.18em] text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              <span>Cadastro Blindado • Argon2id • LGPD & Mercado Pago</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">
              ABRA SUA CONTA CULTIVIDA
            </h1>
            <p className="mt-1.5 text-xs text-cultivida-linen/80 sm:text-sm">
              Gerencie pedidos, múltiplos endereços e sua carteira de cartões tokenizados com segurança máxima.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-8 p-6 sm:p-10" noValidate>
            {serverError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-300 bg-red-50 p-4 text-xs font-semibold text-red-900"
              >
                {serverError}
              </div>
            )}

            {/* Bloco 1: Dados Pessoais */}
            <div>
              <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-cultivida-botanical">
                1. Identificação do Titular
              </h2>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    Nome Completo
                  </label>
                  <input
                    type="text"
                    autoComplete="name"
                    {...register("fullName")}
                    placeholder="Ex: Helena Costa Ribeiro"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.fullName && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{errors.fullName.message}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                      CPF ou CNPJ
                    </label>
                    {docValidInfo.valid && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-cultivida-botanical">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {docValidInfo.type} válido
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    {...register("documentNumber", {
                      onChange: (e) => {
                        e.target.value = formatCpfOrCnpj(e.target.value);
                      },
                    })}
                    placeholder="000.000.000-00"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-semibold tabular-nums focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.documentNumber && (
                    <p className="mt-1 text-xs font-semibold text-red-600">
                      {errors.documentNumber.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    Data de Nascimento
                  </label>
                  <input
                    type="date"
                    {...register("birthDate")}
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-medium tabular-nums focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.birthDate && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{errors.birthDate.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    E-mail
                  </label>
                  <input
                    type="email"
                    autoComplete="email"
                    {...register("email")}
                    placeholder="voce@exemplo.com.br"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{errors.email.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    Celular / WhatsApp
                  </label>
                  <input
                    type="tel"
                    autoComplete="tel"
                    {...register("phone", {
                      onChange: (e) => {
                        e.target.value = formatPhoneBR(e.target.value);
                      },
                    })}
                    placeholder="(11) 99999-9999"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-semibold tabular-nums focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.phone && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{errors.phone.message}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Bloco 2: Endereço com ViaCEP */}
            <div className="border-t border-cultivida-forest/10 pt-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-cultivida-botanical">
                  2. Endereço de Entrega (ViaCEP)
                </h2>
                {cepLoading && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cultivida-botanical">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Consultando ViaCEP...
                  </span>
                )}
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-6">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    CEP
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      {...register("cep", {
                        onChange: (e) => {
                          const formatted = formatCep(e.target.value);
                          e.target.value = formatted;
                          if (stripNonDigits(formatted).length === 8) {
                            void handleLookupCep(formatted);
                          }
                        },
                      })}
                      placeholder="01310-100"
                      className="w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-bold tabular-nums focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                    />
                    <MapPin className="pointer-events-none absolute right-3.5 top-3.5 h-4 w-4 text-cultivida-botanical" />
                  </div>
                  {errors.cep && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{errors.cep.message}</p>
                  )}
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    Logradouro (Rua / Avenida)
                  </label>
                  <input
                    type="text"
                    {...register("street")}
                    placeholder="Av. Paulista"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.street && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{errors.street.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    Número
                  </label>
                  <input
                    type="text"
                    {...register("number")}
                    placeholder="1578"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.number && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{errors.number.message}</p>
                  )}
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    Complemento (Opcional)
                  </label>
                  <input
                    type="text"
                    {...register("complement")}
                    placeholder="Apto 42 / Bloco B"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    Bairro
                  </label>
                  <input
                    type="text"
                    {...register("neighborhood")}
                    placeholder="Bela Vista"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.neighborhood && (
                    <p className="mt-1 text-xs font-semibold text-red-600">
                      {errors.neighborhood.message}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    Cidade
                  </label>
                  <input
                    type="text"
                    {...register("city")}
                    placeholder="São Paulo"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.city && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{errors.city.message}</p>
                  )}
                </div>

                <div className="sm:col-span-1">
                  <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                    UF
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    {...register("state", {
                      onChange: (e) => {
                        e.target.value = e.target.value.toUpperCase();
                      },
                    })}
                    placeholder="SP"
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 text-center text-sm font-bold uppercase focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  {errors.state && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{errors.state.message}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Bloco 3: Senha Forte com Medidor em Tempo Real */}
            <div className="border-t border-cultivida-forest/10 pt-6">
              <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-cultivida-botanical">
                3. Senha Criptografada (Argon2id)
              </h2>

              <div className="mt-4">
                <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                  Crie uma Senha Forte
                </label>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    {...register("password")}
                    placeholder="Mín. 10 caracteres com maiúscula, número e símbolo"
                    className="w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/45 px-4 py-3 pr-11 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    className="absolute right-3.5 top-3 text-cultivida-forest/60 hover:text-cultivida-forest"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs font-semibold text-red-600">{errors.password.message}</p>
                )}

                <PasswordStrengthMeter password={watchedPassword} />
              </div>
            </div>

            {/* Bloco 4: Consentimento LGPD */}
            <div className="space-y-3 border-t border-cultivida-forest/10 pt-6">
              <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-cultivida-forest">
                <input
                  type="checkbox"
                  {...register("acceptTerms")}
                  className="mt-0.5 h-4 w-4 rounded accent-cultivida-botanical"
                />
                <span>
                  Concordo com os <strong>Termos de Uso</strong> e a{" "}
                  <strong>Política de Privacidade (LGPD)</strong> da CultiVida (
                  <code>cultividabr.com.br</code>), ciente do tratamento seguro dos meus dados para processamento de pedidos e prevenção a fraudes.
                </span>
              </label>
              {errors.acceptTerms && (
                <p className="text-xs font-semibold text-red-600">{errors.acceptTerms.message}</p>
              )}

              <label className="flex cursor-pointer items-start gap-3 text-xs text-cultivida-forest/75">
                <input
                  type="checkbox"
                  {...register("marketingOptIn")}
                  className="mt-0.5 h-4 w-4 rounded accent-cultivida-botanical"
                />
                <span>
                  Desejo receber conteúdos sobre cultivo orgânico e ofertas exclusivas <strong>@cultividabr</strong> (opcional).
                </span>
              </label>
            </div>

            <div className="flex flex-col items-center justify-between gap-4 pt-2 sm:flex-row">
              <p className="text-xs text-cultivida-forest/70">
                Já possui conta CultiVida?{" "}
                <Link href="/login" className="font-extrabold text-cultivida-botanical underline">
                  Entrar agora
                </Link>
              </p>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-cultivida-botanical px-8 py-4 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-cultivida-forest disabled:opacity-60 sm:w-auto sm:text-sm"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Criando Conta Segura...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Criar Minha Conta CultiVida</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-cultivida-forest/55">
              <Lock className="h-3.5 w-3.5 text-cultivida-botanical" />
              <span>Sessão protegida com cookies HttpOnly, SameSite=Strict e rotação JWT.</span>
            </div>
          </form>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
