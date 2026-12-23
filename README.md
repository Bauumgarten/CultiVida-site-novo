# Cultivida Produtos Naturais (`cultividabr.com.br` / `@cultividabr`)

> *"Cultivar o natural é o nosso propósito"*  
> **Cultivida Produtos Naturais** — Rua Alcides Santarosa, 574, Garibaldi/RS | CNPJ `45.421.751/0001-10` | WhatsApp `+55 54 99457-6161` | `comercial@cultividabr.com.br`

Plataforma full-stack B2C, B2B (*Oi, Lojista!*) e Operacional/Expedição da **Cultivida Produtos Naturais**, construída com **Next.js 15 App Router**, **React 19**, **TypeScript estrito (`strict: true`)**, **Tailwind CSS**, **Framer Motion** (`prefers-reduced-motion`), **TanStack Query**, **PostgreSQL + Prisma ORM**, **Redis** e **Pino** em conformidade rigorosa com **OWASP Top 10**, **PCI-DSS (Zero-PAN / Zero-CVV)** e **LGPD**.

Documentação completa de arquitetura, ADRs, State Machine de Pedidos, RBAC e Modelo de Ameaças STRIDE: [`/docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

---

## 1. Catálogo Oficial, Direção de Arte por Sabor & Regras Comerciais

- **Transição Dinâmica por Sabor (Contraste WCAG AA validado em temas claros e profundos):**
  1. **Creme de Amendoim** — `R$ 24,90` | **Pix `R$ 24,15` (-3%)** → *Âmbar / Terracota Quente (`#8F3D22`)*
  2. **Creme de Coco & Castanha de Caju** — `R$ 45,90` | **Pix `R$ 44,52` (-3%)** → *Areia / Coco Suave (`#EFE6D5`) com Verde-Folha (`#1F6E3A`) e texto `#163A24`*
  3. **Creme de Castanha de Caju & Cacau** — `R$ 45,90` | **Pix `R$ 44,52` (-3%)** → *Cacau Profundo (`#361C11`)*
  4. **Creme de Castanha de Caju** — `R$ 44,90` | **Pix `R$ 43,55` (-3%)** → *Castanha Natural (`#7A4B21`)*
  5. **Creme de Castanha de Caju & Farinha da Casca da Uva** — `R$ 45,90` | **Pix `R$ 44,52` (-3%)** → *Uva / Vinho Botânico (`#4E234C`)*
- **Política Comercial Server-Authoritative:**
  - **3% de desconto automático no Pix** sobre o subtotal líquido dos produtos.
  - **Parcelamento em até 3x sem juros** no cartão de crédito.
  - **Meios de Pagamento:** **Pix** (QR Code + Copia e Cola), **Boleto Registrado** e **8 Bandeiras de Cartão** (*Visa, Mastercard, Elo, Amex, Diners, Hipercard, Aura e Discover*).
  - **Frete Grátis Regional a partir de Garibaldi/RS:**
    - **Sul (RS, SC, PR):** grátis a partir de **R$ 149,00**
    - **Sudeste e Centro-Oeste:** grátis a partir de **R$ 199,00**
    - **Norte e Nordeste:** grátis a partir de **R$ 249,00**

---

## 2. Rotas, Portais RBAC & Arquitetura de Segurança

| Rota / Endpoint | Papel / Acesso | Responsabilidade |
| :--- | :--- | :--- |
| `/` e `/produtos` | Público | Home editorial multi-tema por sabor, catálogo completo, busca instantânea (`Ctrl+K`) e Drawer de carrinho |
| `/quem-somos`, `/blog`, `/contato` | Público | Manifesto Garibaldi/RS, artigos nutricionais e atendimento direto |
| `/lojista` | Público + `B2B_RESELLER` | Canal B2B **Oi, Lojista!** (credenciamento atacado + envio privado de NF PDF/XML, Cartão CNPJ e IE) |
| `/cadastro` e `/login` | Público | Abertura de conta com CPF/CNPJ Módulo 11, ViaCEP, medidor de senha forte, Argon2id, cookies `HttpOnly; Secure; SameSite=Strict` e 2FA TOTP (`AES-256-GCM`) |
| `/conta` e `/conta/cartoes` | `CUSTOMER` / `B2B_RESELLER` | Pedidos (confirmação/ajuste de endereço pré-envio, envio de comprovante manual `PENDING_REVIEW`, rastreio, NF, confirmação de entrega `DELIVERED` e suporte), Carteira 3D de Cartões Tokenizados, Central de Notificações e Auditoria |
| `/checkout` | Autenticado | Checkout transparente Server-Authoritative (Pix -3%, Cartão até 3x sem juros, Boleto) com `X-Idempotency-Key` e reserva atômica de estoque (`SELECT ... FOR UPDATE`) |
| `/operacao` | `OPERATOR` / `ADMIN` | Fila de expedição, revisão de comprovantes, mudanças de endereço e documentos B2B via URL pré-assinada de 120s, anexo de NF, registro de transportadora/rastreio e ação **"Marcar como enviado"** (`SHIPPED`) com `AuditLog` |
| `/api/health` e `/api/openapi` | Observabilidade | Healthcheck de PostgreSQL/Redis com `X-Request-Id` e contrato OpenAPI 3.1.0 |
| `/api/webhooks/mercadopago` e `/api/webhooks/payments` | Gateways | Reconciliação idempotente autenticada por `HMAC-SHA256` em `crypto.timingSafeEqual` |

### Blindagem de Uploads Privados (Zero `public/`)
- Nenhum arquivo enviado por clientes, lojistas ou operadores é salvo em `public/`.
- `src/server/storage/magic-bytes.ts` inspeciona os **magic bytes binários reais** (`%PDF-`, `\x89PNG`, `\xFF\xD8\xFF` e XML NFe), bloqueia scripts embutidos em PDF (`/JavaScript`, `/Launch`), bloqueia ataques **XXE/DTD** (`<!DOCTYPE`, `<!ENTITY`) em XML, impõe teto de **5 MB**, renomeia com **UUIDv4** em `.private-storage/` (ou S3/R2/GCS privado) e só entrega bytes via **URL pré-assinada HMAC-SHA256 de 120 segundos** após validação de titularidade ou RBAC (`OPERATOR`/`ADMIN`).

---

## 3. Setup Local & Execução

### Pré-requisitos
- **Node.js 20+**
- **PostgreSQL 16/17** (serviço local Windows `postgresql-x64-17` ou `docker compose up -d`)
- **Redis** (opcional em desenvolvimento — possui fallback em memória automático)

### Passo a Passo (Windows PowerShell)

```powershell
# 1. Copie as variáveis de ambiente
Copy-Item .env.example .env

# 2. Instale as dependências
npm.cmd install

# 3. Gere o Prisma Client, aplique o schema no PostgreSQL e popule o catálogo Cultivida
npx.cmd prisma generate
npx.cmd prisma migrate dev --name cultivida_v2
npm.cmd run db:seed

# 4. Inicie a aplicação
npm.cmd run dev
```

Acesse `http://localhost:3000`.

### Contas de Demonstração RBAC (Criadas pelo `db:seed`)
- **Operador de Expedição (`OPERATOR` — acesso a `/operacao`):**
  - E-mail: `expedicao@cultividabr.com.br`
  - Senha: `CultiV!da#Op2026`
- **Lojista Parceiro B2B (`B2B_RESELLER` — acesso ao cofre fiscal em `/lojista`):**
  - E-mail: `lojista@emporioserra.com.br`
  - Senha: `CultiV!da#B2B2026`

---

## 4. Configuração de Pagamentos & Webhooks (Sandbox / Produção)

1. No arquivo `.env`, defina `PAYMENT_GATEWAY_PROVIDER="MERCADOPAGO"` (ou `STRIPE` / `PAGARME`).
2. Para **Mercado Pago**:
   - `NEXT_PUBLIC_MP_PUBLIC_KEY`: chave pública usada **exclusivamente no navegador** para tokenização direta do cartão (PAN e CVV jamais passam pelo servidor Cultivida).
   - `MP_ACCESS_TOKEN`: token privado estritamente server-side para `/v1/customers`, `/cards` e `/v1/payments` (Pix, Cartão até 3x sem juros e Boleto).
   - `MP_WEBHOOK_SECRET`: segredo `HMAC-SHA256` configurado no painel de Webhooks apontando para `https://<seu-dominio>/api/webhooks/mercadopago`.

---

## 5. Verificação de Qualidade, Tipagem & Segurança

```powershell
# Validação do schema Prisma (26 models)
npx.cmd prisma validate

# Checagem estrita de TypeScript (strict: true)
npm.cmd run typecheck

# Suíte de testes automatizados (Vitest: CPF/CNPJ, 8 Bandeiras + Luhn, Argon2id, JWT, 2FA,
# PCI Zero-PAN, RBAC State Machine, Uploads Magic-Bytes/Anti-XXE + Presigned URL 120s,
# Pricing Pix -3% / 3x / Frete Regional e Webhooks HMAC-SHA256)
npm.cmd test

# Build completo de produção Next.js
npx.cmd next build
```
