# Cultivida Produtos Naturais (`cultividabr.com.br`) — Arquitetura Full-Stack, State Machine & Cibersegurança

> **Etapa 1 — Documento Mestre de Arquitetura (ADRs, Fluxos, State Machine & Threat Model)**
> **Empresa:** Cultivida Produtos Naturais — CNPJ `45.421.751/0001-10`
> **Endereço:** Rua Alcides Santarosa, 574 — Garibaldi/RS
> **Contato Oficial:** WhatsApp `+55 54 99457-6161` | E-mail `comercial@cultividabr.com.br` | `@cultividabr`
> **Propósito:** *"Cultivar o natural é o nosso propósito"* — Cremes de castanhas sem glúten, sem lactose, sem conservantes ou aditivos artificiais.
> **Conformidade:** OWASP ASVS L2 / Top 10, PCI-DSS v4.0 (SAQ A / SAQ A-EP — Zero PAN/CVV), LGPD (Lei nº 13.709/2018), WCAG 2.1 AA.

---

## 1. Identidade Visual Dinâmica por Sabor & Regras Comerciais

A interface combina uma base editorial orgânica (**off-white/areia `#F7F3EB`** e **verde-botânico institucional `#1F5C38`**) com **transição fluida de tema cromático** conforme o sabor em evidência, preservando contraste **WCAG AA/AAA** e performance (`CLS = 0`, suporte prioritário aos potes recortados em `assets/cultivida/` e respeito a `prefers-reduced-motion`).

### 1.1 Matriz Oficial de Sabores, Preços (Centavos Inteiros) e Temas

| Produto Cultivida | Ref. Cartão (até 3x s/ juros) / Boleto | Ref. Pix (-3% Server-Side) | Tema & Superfície | Texto / Acento (WCAG AA+) |
| :--- | :--- | :--- | :--- | :--- |
| **Creme de Amendoim** | `R$ 24,90` (`2490`) | `R$ 24,15` (`2415`) | Âmbar / Terracota Quente (`#8F3D22`) | `#FFFDF9` (7.4:1) |
| **Creme de Coco & Castanha de Caju** | `R$ 45,90` (`4590`) | `R$ 44,52` (`4452`) | Areia / Coco Suave (`#EFE6D5`) | `#163A24` / Verde-Folha `#1F6E3A` (9.8:1) |
| **Creme de Castanha de Caju & Cacau** | `R$ 45,90` (`4590`) | `R$ 44,52` (`4452`) | Cacau Profundo (`#361C11`) | `#F9F4EC` (13.1:1) |
| **Creme de Castanha de Caju** | `R$ 44,90` (`4490`) | `R$ 43,55` (`4355`) | Castanha Natural (`#7A4B21`) | `#FFFDF9` (7.1:1) |
| **Creme de Castanha de Caju & Farinha da Casca da Uva** | `R$ 45,90` (`4590`) | `R$ 44,52` (`4452`) | Uva / Vinho Botânico (`#4E234C`) | `#FAF5FA` (11.4:1) |

- **Meios de Pagamento:** **Pix** (3% OFF dinâmico + Copia e Cola), **Boleto Bancário** e **Cartões de Crédito em até 3x sem juros** (**Visa, Mastercard, Elo, Amex, Diners, Hipercard, Aura e Discover**).
- **Regras Claras de Frete Grátis (Expedição Garibaldi/RS):**
  - **Região Sul (RS, SC, PR):** Frete Grátis a partir de `R$ 149,00`.
  - **Sudeste & Centro-Oeste:** Frete Grátis a partir de `R$ 199,00`.
  - **Norte & Nordeste:** Frete Grátis a partir de `R$ 249,00`.

---

## 2. Architecture Decision Records (ADRs)

### ADR-001: Arquitetura Backend Modular em Camadas + Contratos Compartilhados Zod/OpenAPI
- **Decisão:** Separar estritamente `Routes/Controllers` (`src/app/api/**`) → `Use Cases / Domain Services` (`src/server/services/**`) → `Repositories & Adapters` (`src/server/repositories/**`, `src/server/gateways/**`, `src/server/storage/**`). Todas as respostas incluem cabeçalho `X-Request-Id` correlacionado nos logs **Pino** e na tabela `AuditLog`.

### ADR-002: RBAC Rigoroso em 4 Papéis (`CUSTOMER`, `B2B_RESELLER`, `OPERATOR`, `ADMIN`)
- **Decisão:** Nenhuma transição sensível de pedido, pagamento ou homologação B2B confia no papel declarado pelo cliente. O guardião server-side `requireRole([...])` valida o JWT + status ativo da conta no banco:
  - `CUSTOMER`: gerencia perfil, endereços, carteira `PaymentMethod`, solicita ajuste/confirmação de endereço antes de `SHIPPED`, envia comprovante manual (`proofStatus = PENDING_REVIEW`), confirma recebimento (`SHIPPED` → `DELIVERED`) e abre chamado de troca/suporte. **Jamais** pode transicionar pedido para `PAID`, `PREPARING_SHIPMENT` ou `SHIPPED`.
  - `B2B_RESELLER`: acessa tudo de `CUSTOMER` + Portal *"Oi, Lojista!"* para envio e acompanhamento de NF (`PDF`/`XML`), Cartão CNPJ e Inscrição Estadual.
  - `OPERATOR`: opera fila de pedidos pagos, audita e aprova/rejeita comprovantes manuais, documentos B2B e mudanças de endereço com variação de frete, anexa NF/rastreio e executa **"Marcar como enviado"** (`SHIPPED`).
  - `ADMIN`: acesso total operacional + gestão de catálogo, estoque, cupons e auditoria completa.

### ADR-003: Controle Atômico de Estoque (`SELECT ... FOR UPDATE`) & `IdempotencyKey`
- **Decisão:** Durante o checkout, o Redis adquire lock distribuído curto (`SET lock:idem:{userId}:{key} NX PX 60000`) e o PostgreSQL executa `SELECT id, "stockQuantity" FROM product_variants WHERE id IN (...) ORDER BY id FOR UPDATE` dentro de `prisma.$transaction`. A ordenação determinística por `id` elimina deadlocks entre carrinhos concorrentes e impede venda sem saldo (*overselling*). Cada reserva/estorno gera registro imutável em `StockMovement`.

### ADR-004: Abstração Multi-Gateway (`PaymentGatewayPort`) & PCI-DSS Zero-PAN
- **Decisão:** Interface agnóstica suportando **Mercado Pago**, **Stripe** e **Pagar.me**. O número completo do cartão (PAN) e o CVV são tokenizados exclusivamente no cliente; o servidor aplica `assertNoRawCardData()` recursivo e persiste em `PaymentMethod` somente `gatewayProvider`, `gatewayCustomerId`, `cardToken`, `brand`, `last4`, `expMonth`, `expYear` e `isDefault`.

### ADR-005: Segurança de Upload em Object Storage Privado (Magic Bytes + Anti-XXE + Presigned URLs)
- **Decisão:** Nenhum upload de usuário (comprovante B2C, NF PDF/XML, Cartão CNPJ, Inscrição Estadual) é gravado ou servido a partir de `public/`.
  1. **Inspeção Binária (*Magic Bytes*):** Validação real dos primeiros bytes do buffer (`%PDF-` para PDF, `89 50 4E 47` para PNG, `FF D8 FF` para JPEG e validação estrutural UTF-8 sem `<!DOCTYPE` / `<!ENTITY` para XML de NFe, prevenindo **XXE** e **Stored XSS**).
  2. **Isolamento & Nomeação:** Limite estrito de `5 MB`, cálculo de hash `SHA-256`, chave gerada exclusivamente com `UUIDv4` (`private/{category}/{yyyy}/{mm}/{uuid}.{ext}`) sem usar o nome original enviado pelo cliente em caminhos de arquivo.
  3. **Object Storage Privado (S3 / Cloudflare R2 / GCS):** Persistência via `PrivateObjectStoragePort` e leitura exclusivamente mediante **URL pré-assinada de curta duração (TTL = 120s)** emitida após checagem de RBAC/propriedade e registrada em `AuditLog`.

### ADR-006: Central de Notificações & Outbox Assíncrono (In-App + E-mail + WhatsApp Business Ready)
- **Decisão:** Cada transição da máquina de estados grava atomicamente na tabela `Notification` (com `idempotencyKey` única para evitar duplicidade) e enfileira despacho assíncrono em `NotificationOutbox` / worker Redis para **E-mail** e adaptador estruturado para **WhatsApp Business Cloud API**.

---

## 3. State Machine Oficial de Pedidos, Comprovantes e Expedição

### 3.1 Máquina de Estados de `Order` (Enforcement RBAC no Backend)

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT: Checkout Criado (ORDER_CREATED + PAYMENT_PENDING)
    PENDING_PAYMENT --> PAYMENT_UNDER_REVIEW: Cliente envia comprovante manual (PROOF_SUBMITTED / proofStatus=PENDING_REVIEW)
    PAYMENT_UNDER_REVIEW --> PENDING_PAYMENT: Operador rejeita comprovante (proofStatus=REJECTED)
    PENDING_PAYMENT --> PAID: Webhook HMAC aprovado (PAYMENT_CONFIRMED)
    PAYMENT_UNDER_REVIEW --> PAID: Webhook HMAC ou aprovação auditada por OPERATOR/ADMIN (PAYMENT_CONFIRMED)
    PENDING_PAYMENT --> CANCELLED: Expiração / Rejeição + Estorno Atômico de Estoque
    PAID --> PREPARING_SHIPMENT: OPERATOR/ADMIN inicia separação / anexa NF (PREPARING_SHIPMENT / INVOICE_UPLOADED)
    PREPARING_SHIPMENT --> SHIPPED: OPERATOR/ADMIN registra rastreio e marca enviado (SHIPPED)
    SHIPPED --> DELIVERED: Confirmação do Cliente ou Transportadora (DELIVERED)
    PAID --> REFUNDED: Estorno auditado por ADMIN
```

### 3.2 Regras de Transição por Papel (Matriz RBAC)

| Ação / Transição | `CUSTOMER` / `B2B_RESELLER` | `OPERATOR` | `ADMIN` | Webhook `HMAC-SHA256` |
| :--- | :---: | :---: | :---: | :---: |
| Criar pedido (`PENDING_PAYMENT`) | Sim (próprio) | Sim | Sim | Não |
| Confirmar endereço atual pré-envio (`ADDRESS_CONFIRMED`) | Sim (antes de `SHIPPED`) | Sim | Sim | Não |
| Solicitar ajuste de endereço pré-envio | Sim (recalcula CEP; se mudar faixa exige aprovação) | Aprova / Rejeita | Aprova / Rejeita | Não |
| Enviar comprovante manual (`PENDING_REVIEW`) | Sim (jamais autoaprova) | Revisa | Revisa | Não |
| Marcar pedido como `PAID` | **PROIBIDO** | Sim (após revisar comprovante, com `AuditLog`) | Sim | Sim (fonte primária) |
| Iniciar separação (`PREPARING_SHIPMENT`) / Anexar NF | **PROIBIDO** | Sim | Sim | Não |
| Registrar rastreio e **"Marcar como enviado"** (`SHIPPED`) | **PROIBIDO** | Sim (`AuditLog` obrigatório) | Sim | Não |
| Confirmar recebimento (`SHIPPED` → `DELIVERED`) | Sim (próprio pedido) | Sim | Sim | Não |
| Enviar documentos B2B (NF XML/PDF, Cartão CNPJ, IE) | Somente `B2B_RESELLER` (ou onboarding B2B) | Revisa (`APPROVED`/`REJECTED`) | Revisa | Não |

---

## 4. Diagramas de Fluxo dos Subsistemas Críticos

### 4.1 Checkout Transparente, Estoque Atômico (`FOR UPDATE`) e Webhook `HMAC-SHA256`

```mermaid
sequenceDiagram
    autonumber
    actor U as Cliente
    participant API as POST /api/checkout/create
    participant Redis as Redis Lock & Rate Limit
    participant DB as PostgreSQL (Prisma ACID)
    participant GW as PaymentGatewayPort
    participant WH as POST /api/webhooks/payments

    U->>API: Envia { items, addressId, couponCode?, channel } + Idempotency-Key
    API->>Redis: Lock distribuído da Idempotency-Key
    API->>DB: SELECT ... FROM product_variants WHERE id IN (...) ORDER BY id FOR UPDATE
    DB->>DB: Valida saldo, calcula Pix (-3%), cupom, frete Garibaldi/RS e parcelas (até 3x s/ juros)
    DB->>DB: Reserva estoque + cria Order(PENDING_PAYMENT) + Notification(ORDER_CREATED, PAYMENT_PENDING)
    API->>GW: Emite cobrança (Pix QR | Boleto | Cartão Tokenizado)
    GW-->>API: Dados da transação
    API-->>U: 201 Created (QR Pix / Linha Digitável / Confirmação)
    GW->>WH: Notificação assinada (HMAC-SHA256)
    WH->>WH: Valida HMAC em timingSafeEqual + janela anti-replay 300s
    WH->>GW: Consulta status e valor autoritativo na API do Gateway
    WH->>DB: Transaction: Order=PAID + Notification(PAYMENT_CONFIRMED) + Outbox(Email/WhatsApp) + AuditLog
```

### 4.2 Upload Privado Seguro (Comprovantes B2C & Documentos B2B) + Presigned URL

```mermaid
sequenceDiagram
    autonumber
    actor User as Cliente / Lojista B2B
    participant UpAPI as POST /api/uploads/private
    participant Inspector as Magic-Bytes & Anti-XXE Scanner
    participant S3 as Private Object Storage (S3 / R2 / GCS)
    participant DB as PostgreSQL
    actor Op as Operador / Admin
    participant ReadAPI as GET /api/uploads/[objectId]/presign

    User->>UpAPI: Multipart file (<= 5 MB: PDF, JPG, PNG ou XML NFe)
    UpAPI->>Inspector: Inspeciona bytes reais do cabeçalho + bloqueia DTD/ENTITY em XML
    Inspector-->>UpAPI: MIME real verificado + Hash SHA-256
    UpAPI->>S3: Grava em bucket privado com chave UUIDv4 (fora de public/)
    UpAPI->>DB: Cria PrivateStoredObject + PaymentProof/B2BDocument(PENDING_REVIEW) + Notification + AuditLog
    UpAPI-->>User: 201 Created (status: PENDING_REVIEW)
    Op->>ReadAPI: Solicita visualização do documento para auditoria
    ReadAPI->>DB: Verifica RBAC (OPERATOR/ADMIN ou dono do objeto) + grava AuditLog
    ReadAPI->>S3: Gera Presigned URL temporária (TTL = 120 segundos)
    ReadAPI-->>Op: { presignedUrl, expiresInSeconds: 120 }
```

---

## 5. Modelo de Ameaças Completo (STRIDE + OWASP + PCI-DSS + LGPD)

| Ameaça | Cenário de Ataque | Controle Defensivo Implementado |
| :--- | :--- | :--- |
| **Escalonamento de Estado (Broken Access Control)** | Cliente tenta enviar `PATCH /api/orders/123` com `{ status: "PAID" }` ou `{ status: "SHIPPED" }`. | RBAC estrito por rota e caso de uso (`OrderStateMachine.assertTransitionAllowed(role, from, to)`). Clientes recebem `403 Forbidden` + evento `SECURITY_VIOLATION_BLOCKED` em `AuditLog`. |
| **Autoaprovação via Comprovante Falso** | Fraudador anexa PDF qualquer esperando liberação automática do pedido. | Upload de comprovante altera apenas `proofStatus = PENDING_REVIEW` e `Order.status = PAYMENT_UNDER_REVIEW`, exigindo revisão humana explícita de `OPERATOR`/`ADMIN` ou confirmação criptográfica via Webhook do Gateway. |
| **Bypass de Frete Pós-Compra** | Cliente compra com CEP de Garibaldi/RS (Frete Grátis >= R$ 149) e tenta trocar o endereço para outra região antes do envio. | Solicitação de troca de endereço recalcula a faixa de CEP no servidor; se houver alteração de região/custo, bloqueia aplicação direta e cria `OrderAddressChangeRequest(PENDING_REVIEW)` para deliberação operacional. |
| **Upload Malicioso (RCE, Stored XSS, XXE, Path Traversal)** | Envio de HTML/SVG renomeado para `.jpg`, XML com `<!ENTITY xxe SYSTEM "file:///etc/passwd">` ou nome `../../.env`. | Nome original descartado na chave física (`UUIDv4`); validação binária por *magic bytes* (SVG/HTML rejeitados); parser anti-XXE em XML; armazenamento privado fora de `public/` com `Content-Disposition: attachment` / URL pré-assinada curta. |
| **Exposição de Dados de Cartão (PCI-DSS)** | Vazamento de PAN ou CVV em payload, erro de validação ou logs de aplicação. | Tokenização isolada no navegador; `assertNoRawCardData()` recursivo; redação automática de campos sensíveis e PII no logger **Pino**; `PaymentMethod` guarda apenas token e metadados (`brand`, `last4`, `expMonth`, `expYear`). |
| **Venda sem Saldo & Cobrança Duplicada** | Concorrência de alta carga no último item em estoque ou duplo clique no checkout. | Lock Redis + tabela `IdempotencyKey` (`requestHash` SHA-256) + lock pessimista `SELECT ... FOR UPDATE` ordenado no PostgreSQL. |
| **Sequestro de Sessão & Enumeração (LGPD)** | Força bruta, timing attack de descoberta de CPF/e-mail ou roubo de Refresh Token. | Argon2id (`64 MiB`), verificação dummy em tempo constante, cookies `HttpOnly; Secure; SameSite=Strict`, rotação de Refresh Token com revogação integral da `familyId` em reuso e rate limiting distribuído no Redis. |

---

## 6. Visão Geral das Tabelas em `prisma/schema.prisma` (26 Modelos)

1. **Identidade, RBAC & Sessões:** `User` (`CUSTOMER`, `B2B_RESELLER`, `OPERATOR`, `ADMIN`), `RefreshToken`, `EmailVerificationToken`, `PasswordResetToken`, `Address`.
2. **Carteira PCI-DSS:** `PaymentMethod` (8 bandeiras + referência segura multi-gateway).
3. **Catálogo Cultivida & Estoque Atômico:** `Category`, `GoalCollection`, `Product`, `ProductVariant` (`priceInCents`, `pixPriceInCents`, `stockQuantity`, `version`), `StockMovement`, `ProductGoalLink`.
4. **Pedidos, State Machine, Expedição & Pós-Venda:** `Coupon`, `Order`, `OrderItem`, `OrderTimelineEvent`, `OrderAddressChangeRequest`, `PaymentTransaction` (Pix, Cartão 3x, Boleto), `PaymentProofSubmission`, `SupportTicket`, `IdempotencyKey`, `WebhookEvent`.
5. **Storage Privado, Notificações & Outbox:** `PrivateStoredObject`, `Notification`, `NotificationOutbox`.
6. **B2B ("Oi, Lojista!"), Conteúdo & Auditoria:** `B2BInquiry`, `B2BDocument`, `BlogPost`, `ContactMessage`, `AuditLog`.
