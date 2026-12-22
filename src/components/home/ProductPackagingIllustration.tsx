"use client";

import React from "react";
import type { CatalogProductDTO } from "@/lib/catalog/seed-data";

interface ProductPackagingIllustrationProps {
  packagingStyle?: CatalogProductDTO["packagingStyle"];
  primaryHex: string;
  creamFillHex?: string;
  productName: string;
  labelTopLine?: string;
  labelBottomLine?: string;
  botanicalTag?: string;
  weightLabel?: string;
  cutoutAssetPath?: string | null;
  showSplash?: boolean;
  size?: "sm" | "md" | "lg";
}

/**
 * Renderiza prioritariamente a imagem recortada oficial de `assets/cultivida/` (quando presente)
 * com dimensões explícitas (zero CLS) e sombra suave, ou a réplica vetorial fiel do pote Cultivida.
 */
export function ProductPackagingIllustration({
  primaryHex,
  creamFillHex = "#C58940",
  productName,
  labelTopLine,
  labelBottomLine,
  weightLabel = "190g",
  cutoutAssetPath = null,
  showSplash = false,
  size = "lg",
}: ProductPackagingIllustrationProps) {
  const labelBandHex =
    primaryHex.toUpperCase() === "#EFE6D5" ? "#7D4C23" : primaryHex;
  const safeId = `${labelBandHex.slice(1)}_${creamFillHex.slice(1)}_${size}`;

  const fallbackParts = productName
    .replace(/^Creme de /i, "")
    .toLowerCase()
    .split(/\s+&\s+|\s+/);
  const topWord = labelTopLine ?? (fallbackParts[0] ? `${fallbackParts[0]}` : "culti");
  const bottomWord = labelBottomLine ?? (fallbackParts[1] ?? "vida");

  const dimensions =
    size === "sm"
      ? "h-20 w-20"
      : size === "md"
      ? "h-44 w-40"
      : "h-72 w-64 sm:h-[340px] sm:w-[300px]";

  const numericPx = size === "sm" ? 80 : size === "md" ? 176 : 320;

  if (cutoutAssetPath) {
    return (
      <div className={`relative flex items-center justify-center select-none ${dimensions}`}>
        <img
          src={cutoutAssetPath}
          alt={productName}
          width={numericPx}
          height={numericPx}
          loading={size === "lg" ? "eager" : "lazy"}
          className="h-full w-full object-contain drop-shadow-[0_24px_34px_rgba(17,28,22,0.34)]"
        />
      </div>
    );
  }

  return (
    <div className={`relative flex items-center justify-center select-none ${dimensions}`}>
      <svg
        viewBox="0 0 260 300"
        className="h-full w-full drop-shadow-[0_26px_34px_rgba(17,28,22,0.36)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`goldLid_${safeId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8C6419" />
            <stop offset="22%" stopColor="#E7C86E" />
            <stop offset="48%" stopColor="#FFF0B8" />
            <stop offset="72%" stopColor="#C49533" />
            <stop offset="100%" stopColor="#6E4C10" />
          </linearGradient>

          <linearGradient id={`cream_${safeId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={creamFillHex} />
            <stop offset="55%" stopColor={creamFillHex} />
            <stop offset="100%" stopColor="#2A170B" stopOpacity="0.88" />
          </linearGradient>

          <linearGradient id={`glassGloss_${safeId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <stop offset="18%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="76%" stopColor="#000000" stopOpacity="0.04" />
            <stop offset="92%" stopColor="#FFFFFF" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
          </linearGradient>

          <linearGradient id={`splash_${safeId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={creamFillHex} stopOpacity="0.95" />
            <stop offset="100%" stopColor={labelBandHex} stopOpacity="0.92" />
          </linearGradient>
        </defs>

        {showSplash && (
          <g opacity="0.9">
            <path
              d="M44 190 C18 158, 12 108, 36 86 C26 116, 48 134, 62 146 C60 112, 74 78, 96 64 C84 96, 98 118, 118 124 L168 124 C194 114, 214 82, 232 62 C230 98, 206 122, 216 146 C234 156, 250 184, 224 218 C196 244, 72 246, 44 190 Z"
              fill={`url(#splash_${safeId})`}
            />
            <circle cx="30" cy="68" r="6" fill={creamFillHex} />
            <circle cx="236" cy="48" r="7" fill={creamFillHex} />
          </g>
        )}

        <ellipse cx="130" cy="274" rx="76" ry="12" fill="#000000" fillOpacity="0.3" />

        <rect
          x="64"
          y="26"
          width="132"
          height="28"
          rx="10"
          fill={`url(#goldLid_${safeId})`}
        />
        <rect x="68" y="29" width="124" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.35" />
        <rect x="64" y="49" width="132" height="5" fill="#5D3E0A" fillOpacity="0.5" />

        <path d="M72 54 H188 L194 70 H66 Z" fill={creamFillHex} fillOpacity="0.88" />

        <path
          d="M66 70 Q52 78 52 98 V242 Q52 268 78 268 H182 Q208 268 208 242 V98 Q208 78 194 70 Z"
          fill={`url(#cream_${safeId})`}
        />
        <path
          d="M66 70 Q52 78 52 98 V242 Q52 268 78 268 H182 Q208 268 208 242 V98 Q208 78 194 70 Z"
          fill={`url(#glassGloss_${safeId})`}
        />

        <path
          d="M58 246 Q130 260 202 246 Q198 266 180 266 H80 Q62 266 58 246 Z"
          fill="#FFFFFF"
          fillOpacity="0.16"
        />

        <g>
          <path d="M53 102 Q130 107 207 102 V146 Q130 151 53 146 Z" fill="#F5F0E6" />
          <text
            x="130"
            y="133"
            textAnchor="middle"
            fill="#4B3425"
            fontSize="24"
            fontWeight="700"
            letterSpacing="-0.6"
            fontFamily="Georgia, serif"
          >
            cultivida
          </text>

          <path
            d="M53 146 Q130 151 207 146 V232 Q130 238 53 232 Z"
            fill={labelBandHex}
          />

          <text
            x="130"
            y="181"
            textAnchor="middle"
            fill="#F7F5F0"
            fontSize="25"
            fontWeight="800"
            letterSpacing="-0.5"
          >
            {topWord}
          </text>
          <text
            x="130"
            y="207"
            textAnchor="middle"
            fill="#F7F5F0"
            fontSize="25"
            fontWeight="800"
            letterSpacing="-0.5"
          >
            {bottomWord}
          </text>

          <text
            x="130"
            y="224"
            textAnchor="middle"
            fill="#F7F5F0"
            fillOpacity="0.84"
            fontSize="7"
            fontWeight="600"
            letterSpacing="0.8"
          >
            SEM GLÚTEN • SEM LACTOSE • {weightLabel.toUpperCase()}
          </text>
        </g>

        <rect x="61" y="78" width="10" height="176" rx="5" fill="#FFFFFF" fillOpacity="0.24" />
      </svg>
    </div>
  );
}
