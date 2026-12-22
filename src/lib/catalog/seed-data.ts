export type CultiVidaFlavorThemeKey =
  | "PEANUT_TERRACOTTA"
  | "COCONUT_SAND"
  | "CACAO_DEEP"
  | "CASHEW_NATURAL"
  | "GRAPE_BOTANICAL"
  | "BOTANICAL_INST";

export const CULTIVIDA_BRAND = {
  legalName: "Cultivida Produtos Naturais",
  cnpj: "45.421.751/0001-10",
  streetAddress: "Rua Alcides Santarosa, 574",
  cityState: "Garibaldi/RS",
  fullAddress: "Rua Alcides Santarosa, 574 — Garibaldi/RS",
  whatsappDisplay: "+55 54 99457-6161",
  whatsappLink: "https://wa.me/5554994576161",
  email: "comercial@cultividabr.com.br",
  instagram: "@cultividabr",
  domain: "cultividabr.com.br",
  slogan: "Cultivar o natural é o nosso propósito",
} as const;

export interface FloatingElementSpec {
  id: string;
  kind: "leaf" | "drop" | "seed" | "root" | "herb" | "badge";
  label?: string;
  position: "top-left" | "top-right" | "mid-left" | "mid-right" | "bottom-left" | "bottom-right";
  colorHex: string;
  scale: number;
  rotateDeg: number;
  parallaxDepth: number;
}

export interface RoutineSpecItem {
  metric: string;
  value: string;
  detail: string;
}

export interface CatalogVariantDTO {
  id: string;
  sku: string;
  label: string;
  priceInCents: number;
  pixPriceInCents: number;
  compareAtInCents: number | null;
  stockQuantity: number;
  weightGrams: number;
  isDefault: boolean;
}

export interface CatalogProductDTO {
  id: string;
  slug: string;
  categorySlug: string;
  categoryName: string;
  categoryAccentHex: string;
  goalSlugs: string[];
  name: string;
  labelTopLine: string;
  labelBottomLine: string;
  watermarkWord: string;
  creamFillHex: string;
  subtitle: string;
  shortDescription: string;
  description: string;
  ingredientsList: string;
  allergenNotice: string;
  flavorTheme: CultiVidaFlavorThemeKey;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  textOnSurfaceHex: string;
  isLightSurface: boolean;
  packagingStyle: "dropper" | "amber-jar" | "kraft-pouch" | "cultivo-kit" | "spray-bottle";
  botanicalTag: string;
  cutoutAssetPath: string | null;
  mainImageUrl: string;
  floatingElements: FloatingElementSpec[];
  routineSpecs: RoutineSpecItem[];
  highlights: string[];
  isHeroFeatured: boolean;
  heroOrder: number | null;
  isEditorialHighlight: boolean;
  isRoutineSpotlight: boolean;
  isHouseFavorite: boolean;
  isHouseTrio: boolean;
  variants: CatalogVariantDTO[];
}

export interface CatalogCategoryDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  flavorTheme: CultiVidaFlavorThemeKey;
  accentHex: string;
  badgeTextHex: string;
  sortOrder: number;
}

export interface GoalCollectionDTO {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  flavorTheme: CultiVidaFlavorThemeKey;
  accentHex: string;
  coverImageUrl: string;
  featuredProductSlugs: string[];
  sortOrder: number;
}

export interface BlogPostDTO {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  authorName: string;
  coverImageUrl: string;
  readingMinutes: number;
  tags: string[];
  publishedAt: string;
}

/**
 * Calcula preço Pix com 3% de desconto exato em centavos inteiros:
 * R$ 24,90 (2490) -> R$ 24,15 (2415)
 * R$ 45,90 (4590) -> R$ 44,52 (4452)
 * R$ 44,90 (4490) -> R$ 43,55 (4355)
 */
export function calculatePixPriceCents(priceInCents: number): number {
  return Math.round(priceInCents * 0.97);
}

export const CULTIVIDA_CATEGORIES: CatalogCategoryDTO[] = [
  {
    id: "cat_castanha_caju",
    slug: "cremes-castanha-caju",
    name: "Castanha de Caju",
    description: "Cremes artesanais de castanha de caju moídos em pedra em Garibaldi/RS.",
    flavorTheme: "CASHEW_NATURAL",
    accentHex: "#7A4B21",
    badgeTextHex: "#FFFDF9",
    sortOrder: 1,
  },
  {
    id: "cat_sabores_botanicos",
    slug: "coco-cacau-uva",
    name: "Coco, Cacau & Uva",
    description: "Combinações autorais da Serra Gaúcha com coco, cacau puro e farinha da casca da uva.",
    flavorTheme: "GRAPE_BOTANICAL",
    accentHex: "#4E234C",
    badgeTextHex: "#FAF5FA",
    sortOrder: 2,
  },
  {
    id: "cat_amendoim_puro",
    slug: "creme-de-amendoim",
    name: "Amendoim Puro",
    description: "Creme de amendoim integral torrado na medida certa, zero açúcar e zero conservantes.",
    flavorTheme: "PEANUT_TERRACOTTA",
    accentHex: "#8F3D22",
    badgeTextHex: "#FFFDF9",
    sortOrder: 3,
  },
];

export const CULTIVIDA_GOALS: GoalCollectionDTO[] = [
  {
    id: "goal_energia",
    slug: "energia-natural",
    title: "Energia & Pré-Treino",
    subtitle: "Gorduras boas e proteínas naturais para disposição limpa sem picos glicêmicos.",
    flavorTheme: "PEANUT_TERRACOTTA",
    accentHex: "#8F3D22",
    coverImageUrl: "/images/cultivida/hero-coco-caju-banner.jpg",
    featuredProductSlugs: ["creme-de-amendoim", "creme-coco-e-castanha-de-caju"],
    sortOrder: 1,
  },
  {
    id: "goal_serra_gaucha",
    slug: "antioxidantes-uva-cacau",
    title: "Polifenóis: Uva & Cacau",
    subtitle: "Resveratrol da casca da uva da Serra Gaúcha e flavonoides do cacau 100% puro.",
    flavorTheme: "GRAPE_BOTANICAL",
    accentHex: "#4E234C",
    coverImageUrl: "/images/cultivida/lifestyle-caju-uva.jpg",
    featuredProductSlugs: [
      "creme-castanha-de-caju-e-uva",
      "creme-castanha-de-caju-e-cacau",
    ],
    sortOrder: 2,
  },
  {
    id: "goal_culinaria",
    slug: "culinaria-sem-lactose",
    title: "Culinária Sem Glúten & Lactose",
    subtitle: "Textura sedosa de moinho de pedra para receitas doces, salgadas, frutas e pães.",
    flavorTheme: "CASHEW_NATURAL",
    accentHex: "#7A4B21",
    coverImageUrl: "/images/cultivida/lineup-cremes-board.jpg",
    featuredProductSlugs: ["creme-de-castanha-de-caju", "creme-coco-e-castanha-de-caju"],
    sortOrder: 3,
  },
  {
    id: "goal_rotina_familia",
    slug: "rotina-toda-familia",
    title: "Rótulo Limpo em Família",
    subtitle: "Zero conservantes e zero aditivos artificiais para adultos e crianças.",
    flavorTheme: "BOTANICAL_INST",
    accentHex: "#1F5C38",
    coverImageUrl: "/images/cultivida/lineup-cremes-board.jpg",
    featuredProductSlugs: [
      "creme-coco-e-castanha-de-caju",
      "creme-castanha-de-caju-e-cacau",
    ],
    sortOrder: 4,
  },
];

export const CULTIVIDA_PRODUCTS: CatalogProductDTO[] = [
  {
    id: "prod_coco_castanha_caju",
    slug: "creme-coco-e-castanha-de-caju",
    categorySlug: "coco-cacau-uva",
    categoryName: "Coco, Cacau & Uva",
    categoryAccentHex: "#1F6E3A",
    goalSlugs: ["energia-natural", "culinaria-sem-lactose", "rotina-toda-familia"],
    name: "Creme de Coco & Castanha de Caju",
    labelTopLine: "coco&",
    labelBottomLine: "caju",
    watermarkWord: "COCO & CAJU",
    creamFillHex: "#C9924A",
    subtitle: "Suavidade tropical do coco integral com castanha de caju moída em pedra",
    shortDescription:
      "Sem glúten, sem lactose, sem açúcar adicionado e livre de conservantes. Moído lentamente em pedra em Garibaldi/RS para textura ultra aveludada.",
    description:
      "Um dos carros-chefes da Cultivida Produtos Naturais: unimos castanhas de caju selecionadas e lascas de coco desidratado puro em moagem lenta de pedra. O resultado é um creme naturalmente adocicado, branco-amendoado e incrivelmente macio.",
    ingredientsList: "Castanha de caju torrada e coco integral desidratado.",
    allergenNotice: "ALÉRGICOS: CONTÉM CASTANHA-DE-CAJU. NÃO CONTÉM GLÚTEN. NÃO CONTÉM LACTOSE.",
    flavorTheme: "COCONUT_SAND",
    // Superfície Areia/Coco suave com texto verde-escuro profundo (contraste 9.8:1 WCAG AAA!) e acento verde-folha
    primaryHex: "#EFE6D5",
    secondaryHex: "#DFD1B8",
    accentHex: "#1F6E3A",
    textOnSurfaceHex: "#163A24",
    isLightSurface: true,
    packagingStyle: "amber-jar",
    botanicalTag: "Moinho de Pedra",
    cutoutAssetPath: "/assets/cultivida/coco-e-caju.png",
    mainImageUrl: "/images/cultivida/hero-coco-caju-banner.jpg",
    floatingElements: [
      { id: "cc1", kind: "leaf", position: "top-left", colorHex: "#1F6E3A", scale: 1.06, rotateDeg: -14, parallaxDepth: 26 },
      { id: "cc2", kind: "drop", position: "top-right", colorHex: "#8C5828", scale: 1.0, rotateDeg: 14, parallaxDepth: 30 },
      { id: "cc3", kind: "badge", label: "ZERO LACTOSE & GLÚTEN", position: "bottom-left", colorHex: "#163A24", scale: 1, rotateDeg: -4, parallaxDepth: 18 },
      { id: "cc4", kind: "seed", position: "bottom-right", colorHex: "#1F6E3A", scale: 1.04, rotateDeg: 18, parallaxDepth: 24 },
    ],
    routineSpecs: [
      { metric: "Ingredientes", value: "Apenas 2", detail: "Castanha de caju selecionada e coco integral puro" },
      { metric: "Açúcar / Aditivos", value: "0 g", detail: "Zero açúcar refinado, zero conservantes ou emulsificantes" },
      { metric: "Processo", value: "Moinho de Pedra", detail: "Baixa rotação preservando gorduras boas e micronutrientes" },
      { metric: "Origem", value: "Garibaldi/RS", detail: "Produzido artesanalmente na Serra Gaúcha" },
    ],
    highlights: [
      "100% natural, vegano, sem glúten e sem lactose",
      "Desconto imediato no Pix (R$ 44,52) ou até 3x sem juros",
      "Moído em moinho de pedra para cremosidade superior",
      "Pote de vidro reciclável com tampa metálica dourada",
    ],
    isHeroFeatured: true,
    heroOrder: 1,
    isEditorialHighlight: true,
    isRoutineSpotlight: false,
    isHouseFavorite: true,
    isHouseTrio: true,
    variants: [
      {
        id: "var_coco_caju_190g",
        sku: "CV-COC-190",
        label: "Pote 190g",
        priceInCents: 4590,
        pixPriceInCents: 4452,
        compareAtInCents: null,
        stockQuantity: 85,
        weightGrams: 340,
        isDefault: true,
      },
      {
        id: "var_coco_caju_45g",
        sku: "CV-COC-045",
        label: "Mini 45g",
        priceInCents: 1690,
        pixPriceInCents: 1639,
        compareAtInCents: null,
        stockQuantity: 110,
        weightGrams: 115,
        isDefault: false,
      },
    ],
  },
  {
    id: "prod_amendoim",
    slug: "creme-de-amendoim",
    categorySlug: "creme-de-amendoim",
    categoryName: "Amendoim Puro",
    categoryAccentHex: "#8F3D22",
    goalSlugs: ["energia-natural"],
    name: "Creme de Amendoim",
    labelTopLine: "amen",
    labelBottomLine: "doim",
    watermarkWord: "AMENDOIM",
    creamFillHex: "#BE8956",
    subtitle: "Amendoim selecionado torrado artesanalmente — proteína vegetal pura e sedosa",
    shortDescription:
      "Ingrediente único, torra precisa e textura cremosa de moinho de pedra. Rico em proteínas vegetais, sem açúcar, sem glúten e sem lactose.",
    description:
      "Nosso Creme de Amendoim eleva o clássico diário a um padrão gourmet natural: grãos selecionados livres de aflatoxinas, torrados em pequenos lotes em Garibaldi/RS e refinados até derreter na boca.",
    ingredientsList: "Amendoim torrado integral.",
    allergenNotice: "ALÉRGICOS: CONTÉM AMENDOIM. PODE CONTER CASTANHA-DE-CAJU. NÃO CONTÉM GLÚTEN. NÃO CONTÉM LACTOSE.",
    flavorTheme: "PEANUT_TERRACOTTA",
    primaryHex: "#8F3D22",
    secondaryHex: "#3D180C",
    accentHex: "#FDE68A",
    textOnSurfaceHex: "#FFFDF9",
    isLightSurface: false,
    packagingStyle: "amber-jar",
    botanicalTag: "100% Amendoim",
    cutoutAssetPath: "/assets/cultivida/amendoim.png",
    mainImageUrl: "/images/cultivida/lineup-cremes-board.jpg",
    floatingElements: [
      { id: "am1", kind: "seed", position: "top-left", colorHex: "#FDE68A", scale: 1.06, rotateDeg: -16, parallaxDepth: 26 },
      { id: "am2", kind: "drop", position: "top-right", colorHex: "#FDBA74", scale: 1.0, rotateDeg: 14, parallaxDepth: 28 },
      { id: "am3", kind: "badge", label: "PIX R$ 24,15", position: "bottom-left", colorHex: "#FFFDF9", scale: 1, rotateDeg: -5, parallaxDepth: 18 },
      { id: "am4", kind: "leaf", position: "bottom-right", colorHex: "#A7F3D0", scale: 1, rotateDeg: 16, parallaxDepth: 22 },
    ],
    routineSpecs: [
      { metric: "Composição", value: "100% Integral", detail: "Apenas amendoim selecionado sem óleo hidrogenado" },
      { metric: "Proteína Natural", value: "28 g / 100g", detail: "Excelente aporte proteico para pré e pós-treino" },
      { metric: "Conservantes", value: "Zero", detail: "Estabilidade natural pela qualidade da torra e vedação" },
      { metric: "Custo-Benefício", value: "R$ 24,15 Pix", detail: "Nutrição diária acessível direto da fábrica" },
    ],
    highlights: [
      "Apenas R$ 24,90 (ou R$ 24,15 à vista no Pix)",
      "Ingrediente único: 100% amendoim selecionado",
      "Sem açúcar, sem sal adicionado, sem glúten e sem lactose",
    ],
    isHeroFeatured: true,
    heroOrder: 2,
    isEditorialHighlight: false,
    isRoutineSpotlight: false,
    isHouseFavorite: true,
    isHouseTrio: false,
    variants: [
      {
        id: "var_amendoim_190g",
        sku: "CV-AME-190",
        label: "Pote 190g",
        priceInCents: 2490,
        pixPriceInCents: 2415,
        compareAtInCents: null,
        stockQuantity: 150,
        weightGrams: 340,
        isDefault: true,
      },
      {
        id: "var_amendoim_45g",
        sku: "CV-AME-045",
        label: "Mini 45g",
        priceInCents: 1090,
        pixPriceInCents: 1057,
        compareAtInCents: null,
        stockQuantity: 120,
        weightGrams: 115,
        isDefault: false,
      },
    ],
  },
  {
    id: "prod_caju_cacau",
    slug: "creme-castanha-de-caju-e-cacau",
    categorySlug: "coco-cacau-uva",
    categoryName: "Coco, Cacau & Uva",
    categoryAccentHex: "#361C11",
    goalSlugs: ["antioxidantes-uva-cacau", "rotina-toda-familia"],
    name: "Creme de Castanha de Caju & Cacau",
    labelTopLine: "caju&",
    labelBottomLine: "cacau",
    watermarkWord: "CAJU & CACAU",
    creamFillHex: "#4B2818",
    subtitle: "Intensidade do cacau puro combinada à cremosidade nobre da castanha de caju",
    shortDescription:
      "O prazer do chocolate verdadeiro sem leite, sem açúcar refinado, sem óleo de palma e sem conservantes artificiais.",
    description:
      "Criado para substituir pastas achocolatadas ultraprocessadas por saúde real: o cacau alcalino zero açúcar encontra a base amanteigada da castanha de caju moída em pedra.",
    ingredientsList: "Castanha de caju torrada e cacau 100% puro.",
    allergenNotice: "ALÉRGICOS: CONTÉM CASTANHA-DE-CAJU. NÃO CONTÉM GLÚTEN. NÃO CONTÉM LACTOSE.",
    flavorTheme: "CACAO_DEEP",
    primaryHex: "#361C11",
    secondaryHex: "#190C07",
    accentHex: "#F59E0B",
    textOnSurfaceHex: "#F9F4EC",
    isLightSurface: false,
    packagingStyle: "amber-jar",
    botanicalTag: "Cacau 100% Puro",
    cutoutAssetPath: "/assets/cultivida/caju-e-cacau.png",
    mainImageUrl: "/images/cultivida/lineup-cremes-board.jpg",
    floatingElements: [
      { id: "ca1", kind: "seed", position: "top-left", colorHex: "#FDBA74", scale: 1.05, rotateDeg: -18, parallaxDepth: 28 },
      { id: "ca2", kind: "drop", position: "top-right", colorHex: "#F59E0B", scale: 1.0, rotateDeg: 15, parallaxDepth: 30 },
      { id: "ca3", kind: "badge", label: "ZERO ÓLEO DE PALMA", position: "bottom-right", colorHex: "#F9F4EC", scale: 1, rotateDeg: 5, parallaxDepth: 18 },
      { id: "ca4", kind: "leaf", position: "bottom-left", colorHex: "#6EE7B7", scale: 0.95, rotateDeg: -12, parallaxDepth: 22 },
    ],
    routineSpecs: [
      { metric: "Cacau Nobre", value: "100% Puro", detail: "Fonte natural de magnésio, ferro e flavonoides" },
      { metric: "Óleo de Palma", value: "0%", detail: "Cremosidade obtida apenas da própria castanha de caju" },
      { metric: "Glúten e Lactose", value: "Isento", detail: "Seguro para intolerantes à lactose e celíacos" },
      { metric: "Valor no Pix", value: "R$ 44,52", detail: "Ou R$ 45,90 em até 3x de R$ 15,30 sem juros" },
    ],
    highlights: [
      "Sabor intenso de cacau real sem amargor excessivo",
      "Livre de leite, lactose, glúten e gordura trans",
    ],
    isHeroFeatured: true,
    heroOrder: 3,
    isEditorialHighlight: false,
    isRoutineSpotlight: false,
    isHouseFavorite: true,
    isHouseTrio: true,
    variants: [
      {
        id: "var_caju_cacau_190g",
        sku: "CV-CAC-190",
        label: "Pote 190g",
        priceInCents: 4590,
        pixPriceInCents: 4452,
        compareAtInCents: null,
        stockQuantity: 92,
        weightGrams: 340,
        isDefault: true,
      },
      {
        id: "var_caju_cacau_45g",
        sku: "CV-CAC-045",
        label: "Mini 45g",
        priceInCents: 1690,
        pixPriceInCents: 1639,
        compareAtInCents: null,
        stockQuantity: 105,
        weightGrams: 115,
        isDefault: false,
      },
    ],
  },
  {
    id: "prod_castanha_caju_pura",
    slug: "creme-de-castanha-de-caju",
    categorySlug: "cremes-castanha-caju",
    categoryName: "Castanha de Caju",
    categoryAccentHex: "#7A4B21",
    goalSlugs: ["culinaria-sem-lactose", "energia-natural"],
    name: "Creme de Castanha de Caju",
    labelTopLine: "castanha",
    labelBottomLine: "de caju",
    watermarkWord: "CASTANHA PURO",
    creamFillHex: "#D19C60",
    subtitle: "100% castanha de caju integral — neutro, sedoso e versátil na alta gastronomia saudável",
    shortDescription:
      "Um único ingrediente nobre moído em pedra. Substitui creme de leite, manteiga e requeijão em receitas doces ou salgadas.",
    description:
      "A expressão mais pura da castanha de caju brasileira trabalhada em Garibaldi/RS. Sem sal, sem açúcar e sem aditivos: entrega textura acetinada ideal tanto para espalhar no pão quanto para preparar molhos e leites vegetais instantâneos.",
    ingredientsList: "Castanha de caju torrada integral.",
    allergenNotice: "ALÉRGICOS: CONTÉM CASTANHA-DE-CAJU. NÃO CONTÉM GLÚTEN. NÃO CONTÉM LACTOSE.",
    flavorTheme: "CASHEW_NATURAL",
    primaryHex: "#7A4B21",
    secondaryHex: "#2E1A09",
    accentHex: "#FDE68A",
    textOnSurfaceHex: "#FFFDF9",
    isLightSurface: false,
    packagingStyle: "amber-jar",
    botanicalTag: "Ingrediente Único",
    cutoutAssetPath: "/assets/cultivida/castanha-de-caju.png",
    mainImageUrl: "/images/cultivida/lineup-cremes-board.jpg",
    floatingElements: [
      { id: "cj1", kind: "leaf", position: "top-left", colorHex: "#86EFAC", scale: 1.05, rotateDeg: -14, parallaxDepth: 25 },
      { id: "cj2", kind: "seed", position: "top-right", colorHex: "#FDE68A", scale: 1.0, rotateDeg: 16, parallaxDepth: 28 },
      { id: "cj3", kind: "badge", label: "100% CASTANHA", position: "bottom-left", colorHex: "#FFFDF9", scale: 1, rotateDeg: -4, parallaxDepth: 18 },
    ],
    routineSpecs: [
      { metric: "Pureza Absoluta", value: "1 Ingrediente", detail: "Somente castanha de caju selecionada moída em pedra" },
      { metric: "Versatilidade", value: "Doce & Salgado", detail: "Base limpa para risotos veganos, cafés, frutas e bowls" },
      { metric: "Minerais", value: "Zinco & Magnésio", detail: "Nutrientes intrínsecos preservados em baixa temperatura" },
      { metric: "Valor no Pix", value: "R$ 43,55", detail: "Ou R$ 44,90 em até 3x sem juros no cartão" },
    ],
    highlights: [
      "Ingrediente único: 100% castanha de caju integral",
      "Substituto culinário natural para laticínios",
    ],
    isHeroFeatured: true,
    heroOrder: 4,
    isEditorialHighlight: false,
    isRoutineSpotlight: false,
    isHouseFavorite: true,
    isHouseTrio: false,
    variants: [
      {
        id: "var_castanha_caju_190g",
        sku: "CV-CAJ-190",
        label: "Pote 190g",
        priceInCents: 4490,
        pixPriceInCents: 4355,
        compareAtInCents: null,
        stockQuantity: 78,
        weightGrams: 340,
        isDefault: true,
      },
      {
        id: "var_castanha_caju_45g",
        sku: "CV-CAJ-045",
        label: "Mini 45g",
        priceInCents: 1650,
        pixPriceInCents: 1601,
        compareAtInCents: null,
        stockQuantity: 95,
        weightGrams: 115,
        isDefault: false,
      },
    ],
  },
  {
    id: "prod_caju_farinha_uva",
    slug: "creme-castanha-de-caju-e-uva",
    categorySlug: "coco-cacau-uva",
    categoryName: "Coco, Cacau & Uva",
    categoryAccentHex: "#4E234C",
    goalSlugs: ["antioxidantes-uva-cacau", "rotina-toda-familia"],
    name: "Creme de Castanha de Caju & Farinha da Casca da Uva",
    labelTopLine: "caju&",
    labelBottomLine: "uva",
    watermarkWord: "CAJU & UVA",
    creamFillHex: "#543052",
    subtitle: "Terroir de Garibaldi/RS: castanha de caju cremosa + farinha antioxidante da casca da uva",
    shortDescription:
      "Assinatura autoral da Serra Gaúcha rica em resveratrol e fibras naturais, sem açúcar adicionado, sem glúten e sem lactose.",
    description:
      "Nascido no coração da Serra Gaúcha (Garibaldi/RS), este creme celebra o upcycling nobre e funcional da farinha da casca da uva orgânica unido à castanha de caju em moinho de pedra. Entrega notas frutadas autênticas e altíssimo teor de polifenóis.",
    ingredientsList: "Castanha de caju torrada e farinha integral da casca da uva.",
    allergenNotice: "ALÉRGICOS: CONTÉM CASTANHA-DE-CAJU. NÃO CONTÉM GLÚTEN. NÃO CONTÉM LACTOSE.",
    flavorTheme: "GRAPE_BOTANICAL",
    primaryHex: "#4E234C",
    secondaryHex: "#200D20",
    accentHex: "#E9D5FF",
    textOnSurfaceHex: "#FAF5FA",
    isLightSurface: false,
    packagingStyle: "amber-jar",
    botanicalTag: "Terroir Serra Gaúcha",
    cutoutAssetPath: "/assets/cultivida/caju-e-uva.png",
    mainImageUrl: "/images/cultivida/lifestyle-caju-uva.jpg",
    floatingElements: [
      { id: "uv1", kind: "drop", position: "top-left", colorHex: "#E9D5FF", scale: 1.05, rotateDeg: -14, parallaxDepth: 30 },
      { id: "uv2", kind: "leaf", position: "top-right", colorHex: "#86EFAC", scale: 1.05, rotateDeg: 18, parallaxDepth: 26 },
      { id: "uv3", kind: "badge", label: "RICO EM RESVERATROL", position: "bottom-left", colorHex: "#FAF5FA", scale: 1, rotateDeg: -4, parallaxDepth: 18 },
      { id: "uv4", kind: "seed", position: "bottom-right", colorHex: "#F5D0FE", scale: 0.96, rotateDeg: 20, parallaxDepth: 24 },
    ],
    routineSpecs: [
      { metric: "Ativo Botânico", value: "Casca da Uva", detail: "Fonte natural concentrada de resveratrol e antocianinas" },
      { metric: "Açúcar Adicionado", value: "0,0 g", detail: "Apenas notas naturais da uva e da castanha de caju" },
      { metric: "Identidade Local", value: "Serra Gaúcha", detail: "Desenvolvido em Garibaldi/RS com matérias-primas rastreadas" },
      { metric: "Valor no Pix", value: "R$ 44,52", detail: "Ou R$ 45,90 em até 3x sem juros" },
    ],
    highlights: [
      "Exclusividade Cultivida da Serra Gaúcha (Garibaldi/RS)",
      "Rico em antioxidantes naturais da casca da uva",
      "Sem glúten, sem lactose e sem conservantes",
    ],
    isHeroFeatured: true,
    heroOrder: 5,
    isEditorialHighlight: false,
    isRoutineSpotlight: true,
    isHouseFavorite: true,
    isHouseTrio: true,
    variants: [
      {
        id: "var_caju_uva_190g",
        sku: "CV-UVA-190",
        label: "Pote 190g",
        priceInCents: 4590,
        pixPriceInCents: 4452,
        compareAtInCents: null,
        stockQuantity: 88,
        weightGrams: 340,
        isDefault: true,
      },
      {
        id: "var_caju_uva_45g",
        sku: "CV-UVA-045",
        label: "Mini 45g",
        priceInCents: 1690,
        pixPriceInCents: 1639,
        compareAtInCents: null,
        stockQuantity: 115,
        weightGrams: 115,
        isDefault: false,
      },
    ],
  },
];

export const CULTIVIDA_BLOG_POSTS: BlogPostDTO[] = [
  {
    id: "blog_moinho_de_pedra",
    slug: "por-que-o-moinho-de-pedra-preserva-os-nutrientes-das-castanhas",
    title: "Por que o moinho de pedra transforma a textura e preserva os nutrientes das castanhas?",
    excerpt:
      "Entenda como a moagem lenta em baixa temperatura realizada na nossa fábrica em Garibaldi/RS evita a oxidação das gorduras boas e dispensa emulsificantes.",
    content:
      "Na indústria convencional, pastas de oleaginosas são trituradas em lâminas metálicas de altíssima rotação que elevam rapidamente a temperatura da massa e oxidam ácidos graxos sensíveis. Na Cultivida Produtos Naturais, em Garibaldi/RS, utilizamos moinhos de pedra de granito em baixa rotação contínua. Esse processo artesanal reduz as partículas a menos de 20 mícrons sem superaquecer o alimento, liberando naturalmente os óleos nobres da castanha de caju e do amendoim e entregando brilho e cremosidade sem uma única gota de óleo adicionado.",
    category: "Processo Artesanal",
    authorName: "Equipe Cultivida Garibaldi/RS",
    coverImageUrl: "/images/cultivida/hero-coco-caju-banner.jpg",
    readingMinutes: 4,
    tags: ["Moinho de Pedra", "Rótulo Limpo", "Garibaldi/RS"],
    publishedAt: "2026-11-18T10:00:00.000Z",
  },
  {
    id: "blog_farinha_casca_uva",
    slug: "beneficios-da-farinha-da-casca-da-uva-da-serra-gaucha",
    title: "Farinha da casca da uva + castanha de caju: o encontro antioxidante da Serra Gaúcha",
    excerpt:
      "Rica em resveratrol, fibras solúveis e antocianinas, a casca da uva ganha protagonismo funcional no creme mais autoral da Cultivida.",
    content:
      "Viver em Garibaldi, na Serra Gaúcha, nos conectou a um dos ingredientes funcionais mais extraordinários da natureza: a casca da uva. É nela que a planta concentra polifenóis e resveratrol para se proteger. Ao desidratar suavemente e transformar essa casca em farinha finíssima combinada à castanha de caju em moinho de pedra, criamos um creme sem açúcar adicionado, vibrante e perfeito para acompanhar frutas matinais, iogurtes vegetais e pães de fermentação natural.",
    category: "Nutrição Funcional",
    authorName: "Nutrição Cultivida",
    coverImageUrl: "/images/cultivida/lifestyle-caju-uva.jpg",
    readingMinutes: 5,
    tags: ["Resveratrol", "Serra Gaúcha", "Sem Açúcar"],
    publishedAt: "2026-12-02T14:00:00.000Z",
  },
  {
    id: "blog_receitas_sem_lactose",
    slug: "3-formas-de-usar-creme-de-castanha-de-caju-na-cozinha-sem-lactose",
    title: "3 formas práticas de substituir laticínios usando Creme de Castanha de Caju Puro",
    excerpt:
      "Do molho branco cremoso instantâneo ao cappuccino vegetal espumoso: veja como um único ingrediente resolve receitas doces e salgadas.",
    content:
      "Por ter sabor neutro e granulometria ultrafina de moinho de pedra, o Creme de Castanha de Caju Puro Cultivida emulsifica instantaneamente com água morna. Basta bater 2 colheres de sopa com 200ml de água filtrada para obter um creme culinário fresco, sem lactose, sem glúten e sem espessantes artificiais — pronto para finalizar massas sem glúten, cafés especiais ou ganaches com cacau.",
    category: "Receitas Limpas",
    authorName: "Cozinha Cultivida",
    coverImageUrl: "/images/cultivida/lineup-cremes-board.jpg",
    readingMinutes: 3,
    tags: ["Sem Lactose", "Sem Glúten", "Culinária"],
    publishedAt: "2026-12-12T09:30:00.000Z",
  },
];

export interface SeedCouponDef {
  code: string;
  description: string;
  discountType: "PERCENTAGE" | "FIXED_CENTS";
  discountValue: number;
  minSubtotalInCents: number;
  maxDiscountInCents: number | null;
}

export const CULTIVIDA_COUPONS: SeedCouponDef[] = [
  {
    code: "CULTIVIDA10",
    description: "10% OFF nos cremes artesanais Cultivida",
    discountType: "PERCENTAGE",
    discountValue: 10,
    minSubtotalInCents: 6000,
    maxDiscountInCents: 5000,
  },
  {
    code: "SERRA15",
    description: "R$ 15,00 OFF em pedidos acima de R$ 130,00",
    discountType: "FIXED_CENTS",
    discountValue: 1500,
    minSubtotalInCents: 13000,
    maxDiscountInCents: 1500,
  },
];
