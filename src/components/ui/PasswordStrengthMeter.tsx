"use client";

import React from "react";
import { Check, Circle } from "lucide-react";
import { evaluatePasswordStrength } from "@/lib/validators/password";

interface PasswordStrengthMeterProps {
  password: string;
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const report = evaluatePasswordStrength(password);

  const barColor =
    report.score <= 1
      ? "bg-red-500"
      : report.score === 2
      ? "bg-orange-500"
      : report.score === 3
      ? "bg-amber-500"
      : "bg-cultivida-botanical";

  const requirements = [
    { ok: report.checks.minLength, label: "Mínimo de 10 caracteres" },
    { ok: report.checks.hasUppercase, label: "Letra maiúscula (A-Z)" },
    { ok: report.checks.hasLowercase, label: "Letra minúscula (a-z)" },
    { ok: report.checks.hasNumber, label: "Número (0-9)" },
    { ok: report.checks.hasSymbol, label: "Símbolo especial (!@#$...)" },
    { ok: report.checks.noCommonPatterns, label: "Sem sequências triviais" },
  ];

  return (
    <div className="mt-2.5 rounded-2xl border border-cultivida-forest/10 bg-cultivida-linen/70 p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-cultivida-forest/70">Força da senha:</span>
        <span
          className={`font-extrabold ${
            report.isCompliant ? "text-cultivida-botanical" : "text-cultivida-forest"
          }`}
        >
          {password.length === 0 ? "Digite sua senha" : report.label}
        </span>
      </div>

      {/* 5 barras de progresso */}
      <div className="mt-2 grid grid-cols-5 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((level) => (
          <div
            key={level}
            className={`h-1.5 rounded-full transition-colors duration-300 ${
              password.length > 0 && report.score >= level
                ? barColor
                : "bg-cultivida-forest/15"
            }`}
          />
        ))}
      </div>

      <ul className="mt-3 grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2">
        {requirements.map((req) => (
          <li
            key={req.label}
            className={`flex items-center gap-1.5 font-medium ${
              req.ok ? "text-cultivida-botanical" : "text-cultivida-forest/60"
            }`}
          >
            {req.ok ? (
              <Check className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Circle className="h-3 w-3 shrink-0 opacity-50" />
            )}
            <span>{req.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
