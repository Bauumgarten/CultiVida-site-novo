# CultiVida (`cultividabr.com.br` / `@cultividabr`) — Plataforma E-Commerce & Contas Blindadas

Plataforma full-stack de e-commerce D2C e gestão de contas da **CultiVida**, projetada com **Next.js App Router (TypeScript estrito)**, **Tailwind CSS**, **Framer Motion**, **PostgreSQL + Prisma ORM** e integração nativa com o **Mercado Pago** (Cartão de Crédito Tokenizado + Carteira Cofre + PIX Instantâneo) seguindo rigorosamente **OWASP Top 10**, **PCI-DSS (Zero-PAN / Zero-CVV)** e **LGPD**.

Documentação arquitetural detalhada e diagramas de sequência: [`/docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

---

## 1. Destaques Visuais & Funcionais

- **Estética & Coreografia Editorial em 8 Seções na Home:**
  1. **Header Fixo/Limpo:** Busca instantânea (`⌘K` / `Ctrl+K`), acesso à conta, selo discreto Mercado Pago e carrinho lateral deslizante (`Drawer`) com barra de progresso de Frete Grátis.
  2. **Hero / Carrossel Multi-Tema:** Mudança fluida de superfície cromática (`#1F6E3A`, `#8F5D0B`, `#9E3B24`, `#163A52`), produto central em composição multicamadas com elementos botânicos flutuantes e mini-cards seletores na base.
  3. **Faixa Editorial com Destaque de Produto:** Composição flutuante à esquerda + manifesto e diferenciais objetivos à direita.
  4. **"Escolha pelo seu objetivo":** Linhas *Vitalidade & Imunidade*, *Cultivo & Terra*, *Equilíbrio & Rotina* e *Nutrição Natural* com filtragem direta no catálogo.
  5. **"Leia o que vai na sua rotina":** Bloco escuro de alto contraste (`#111C16`) com produto flutuante central, chamada à esquerda e indicadores laboratoriais/nutricionais à direita.
  6. **"Tudo para o seu dia a dia":** Catálogo amplo em grade com tags cromáticas por categoria, seletores inline de variação/apresentação, preços com `tabular-nums` e adição rápida `+`.
  7. **"CultiVida em Movimento":** Etapas numeradas interativas (`01` a `04`) à esquerda e painel visual editorial à direita.
  8. **"Os favoritos da casa" & "Os três da casa" + CTA Final:** Best-sellers + bloco final com o trio icônico CultiVida, elementos flutuantes nas bordas e CTAs para compra ou criação de conta.

- **Cibersegurança, Conta & Pagamentos Mercado Pago:**
  - **Abertura de Conta (`/cadastro`):** Validação real Módulo 11 de CPF/CNPJ, consulta automática **ViaCEP** com ajuste manual, medidor de força de senha em tempo real (mín. 10 caracteres + complexidade) e hash **Argon2id**.
  - **Sessão Rotativa & 2FA:** Access JWT curto (15m) + Refresh Token (7d) com rotação e detecção de reuso por `familyId` em cookies `HttpOnly; Secure; SameSite=Strict`, verificação de e-mail e **2FA TOTP** cifrado com `AES-256-GCM`.
  - **Carteira 3D de Cartões (`/conta/cartoes`):** Cartão visual interativo com rotação 3D frente/verso, detecção automática de bandeira, validação de Luhn e tokenização client-side oficial Mercado Pago (`NEXT_PUBLIC_MP_PUBLIC_KEY`). Zero PAN e Zero CVV trafegam no servidor CultiVida.
  - **Checkout Server-Authoritative (`/checkout`) & Webhook (`/api/webhooks/mercadopago`):** Cálculo 100% no backend em centavos, `X-Idempotency-Key` obrigatória, suporte a Cartão parcelado e PIX (QR Code + Copia e Cola) e reconciliação via Webhook validado com `HMAC-SHA256` (`x-signature`).

---

## 2. Pré-Requisitos & Setup Local

1. **Node.js 20+** e **Docker** (opcional, para subir o PostgreSQL local em 1 comando).
2. Copie o arquivo de variáveis de ambiente:

```powershell
Copy-Item .env.example .env
```

3. Suba o banco PostgreSQL 16 via Docker Compose (ou aponte `DATABASE_URL` no `.env` para sua instância PostgreSQL):

```powershell
docker compose up -d
```

4. Instale dependências, gere o Prisma Client, aplique o schema e popule o catálogo oficial CultiVida:

```powershell
npm.cmd install
npx.cmd prisma migrate dev --name init_cultivida
npm.cmd run db:seed
```

5. Inicie o servidor de desenvolvimento:

```powershell
npm.cmd run dev
```

Acesse `http://localhost:3000`.

---

## 3. Como Configurar e Testar com Mercado Pago (Sandbox / Produção)

1. Acesse o [Painel de Desenvolvedores do Mercado Pago](https://www.mercadopago.com.br/developers/panel/app) e crie/abra sua aplicação.
2. Copie suas **Credenciais de Teste** e preencha no arquivo `.env`:
   - `NEXT_PUBLIC_MP_PUBLIC_KEY="TEST-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"` (usada exclusivamente no navegador para `mp.createCardToken`).
   - `MP_ACCESS_TOKEN="TEST-xxxxxxxxxxxxxxxx-xxxxxx-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx-xxxxxxxxx"` (usada exclusivamente no servidor para `/v1/customers`, `/cards` e `/v1/payments`).
3. **Testando Cartões de Teste Mercado Pago:**
   - Utilize os [Cartões de Teste oficiais do Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/test/cards):
     - Use no nome do titular:
       - `APRO` → Pagamento aprovado instantaneamente (`approved`).
       - `OTHE` / `CALL` / `FUND` → Simula recusas específicas (`rejected`) com estorno automático da reserva de estoque.
4. **Testando PIX Instantâneo:**
   - No `/checkout`, selecione **PIX Instantâneo** e clique em **Gerar QR Code PIX Oficial**. O sistema exibirá o QR Code e o código **Copia e Cola**, realizando polling seguro até receber a confirmação.
5. **Testando o Webhook Oficial (`/api/webhooks/mercadopago`):**
   - Exponha sua porta `3000` via HTTPS (ex: `cloudflared tunnel --url http://localhost:3000` ou `ngrok http 3000`).
   - No painel do Mercado Pago em **Webhooks**, cadastre `https://<seu-tunel>/api/webhooks/mercadopago` marcando o evento **Pagamentos (`payment`)**.
   - Copie a **Assinatura Secreta** gerada pelo Mercado Pago para `MP_WEBHOOK_SECRET` no `.env`. O endpoint valida o cabeçalho `x-signature` (`ts` + `v1` via `HMAC-SHA256` em `timingSafeEqual`) e consulta `GET /v1/payments/{id}` antes de atualizar o pedido de forma idempotente.

> **Nota sobre Modo Sandbox Local Desconectado:** Enquanto `NEXT_PUBLIC_MP_PUBLIC_KEY` e `MP_ACCESS_TOKEN` mantiverem os valores iniciais do `.env.example` em ambiente `development`, o sistema ativa um simulador determinístico seguro (mantendo descarte total de PAN/CVV no cliente) para permitir inspeção imediata da UI e fluxos antes da inserção das chaves da conta Mercado Pago. Em `production`, credenciais reais são estritamente obrigatórias.

---

## 4. Comandos de Verificação & Qualidade

```powershell
# Verificação estrita de tipos TypeScript
npm.cmd run typecheck

# Suíte de testes automatizados (CPF/CNPJ, Luhn, Argon2id, JWT, 2FA, PCI Guard, Pricing e Webhook HMAC)
npm.cmd test

# Build completo de produção Next.js
npm.cmd run build
```
