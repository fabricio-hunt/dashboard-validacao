# Planejamento: Pagamentos & Assinatura Recorrente via Stripe no MedStock BI

> **Status:** Implementado. Valores, periodicidade e prazos definidos (ver seção 5).

---

## 1. Visão Geral do Objetivo
Implementar um sistema de faturamento e pagamentos integrado diretamente ao **MedStock BI** utilizando o **Stripe** (infraestrutura líder global para SaaS).
O objetivo é viabilizar cobranças para a **manutenção contínua do dashboard, hospedagem na Vercel, suporte técnico e sincronização automática 2x ao dia com a API do SmartPOS**, com:
1. **Assinatura Recorrente Mensal/Anual** (Modelo SaaS com débito automático em cartão ou lembretes via Pix/Boleto).
2. **Pagamento Pontual/Setup/Evolução** (Pix instantâneo e Cartão de Crédito).
3. **Portal do Cliente Stripe (Customer Portal)** para o cliente gerenciar assinaturas, alterar cartão e baixar comprovantes fiscais/recibos.

---

## 2. O que precisamos para implementar (Checklist Técnico)

### 2.1. Conta Stripe Brasil
1. Conta na [Stripe Brasil](https://stripe.com/br) ativa com CNPJ ou CPF e conta bancária vinculada para repasses em BRL.
2. Ativação dos métodos de pagamento para o Brasil:
   - **Cartão de Crédito** (Visa, Mastercard, Elo, Hipercard, Amex).
   - **PIX** (QR Code e Copia-e-Cola automáticos no Stripe Checkout).
   - **Boleto Bancário** (opcional).

### 2.2. Variáveis de Ambiente Necessárias (`.env.local` e Vercel)
- `STRIPE_SECRET_KEY`: Chave privada do backend (`sk_test_...` ou `sk_live_...`).
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`: Chave pública do frontend (`pk_test_...` ou `pk_live_...`).
- `STRIPE_WEBHOOK_SECRET`: Chave para validar autenticidade dos webhooks de pagamento (`whsec_...`).
- `STRIPE_PRICE_ID_MAINTENANCE`: ID do plano criado na Stripe (`price_...`).

*(Modelo já documentado e versionado no repositório em `.env.example`).*

### 2.3. Dependências de Software
- Pacotes instalados:
  ```bash
  npm install stripe @upstash/redis
  ```
  `@stripe/stripe-js` não é usado: o fluxo é 100% redirecionamento para a Checkout hospedada pela
  Stripe (`session.url`), sem Stripe Elements embutido no dashboard.

---

## 3. Arquitetura da Solução no Dashboard (Next.js App Router)

```
[ Cliente no Dashboard ]
         │
         ▼
[ Aba / Botão "Plano & Manutenção" ]
         │
         ├─► Clica em "Assinar Manutenção" / "Pagar Mensalidade"
         │
         ▼
[ API Route: /api/stripe/checkout ]
         │ (Cria sessão segura no Stripe Checkout)
         ▼
[ Checkout Seguro Oficial da Stripe ]
         │ (Cartão de Crédito ou PIX)
         ├─► Pagamento Aprovado
         │
         ▼
[ Webhook da Stripe: /api/stripe/webhook ]
         │ (Recebe confirmação em tempo real)
         ▼
[ Atualiza Status de Manutenção / Notifica no Painel ]
```

### Por que utilizar o Stripe Checkout?
- **PCI Compliance Total:** O dashboard nunca armazena dados confidenciais de cartão; toda a transação ocorre em ambiente criptografado da Stripe.
- **Suporte Nativo a PIX:** A Stripe gera o QR Code e valida a compensação instantaneamente.
- **Portal de Autoatendimento:** O cliente pode atualizar dados de cobrança e emitir recibos sem sobrecarregar você.

---

## 4. Estrutura de Arquivos Implementada

```
lib/
├── stripe/
│   ├── stripeServer.ts          # Singleton do SDK Stripe (server-only)
│   └── subscriptionPlan.ts      # Valor, moeda, dia de vencimento e janela de alerta
└── billing/
    ├── billingDateMath.ts       # Datas puras (vencimento dia 18, clamp de fim de mês, BRT)
    ├── billingStore.ts          # Leitura/escrita do estado de cobrança no Upstash Redis
    ├── billingStatus.ts         # Deriva ok/warning/blocked a partir do registro + hoje
    ├── paymentDueDateGuard.ts   # Recusa webhook de Checkout de um ciclo já cancelado
    └── adminBypass.ts           # Verificação do cookie de bypass do administrador
app/
└── api/
    ├── billing/
    │   ├── checkout/route.ts        # Cria a Checkout Session do ciclo atual (cartão + Pix)
    │   ├── status/route.ts          # Health-check manual do status de cobrança
    │   └── admin-bypass/route.ts    # Libera acesso ao dono do projeto via token secreto
    └── stripe/
        └── webhook/route.ts         # Confirma pagamento e avança o ciclo (idempotente)
components/
└── billing/
    ├── BillingGate.tsx           # Ponto único de bloqueio, usado em app/layout.tsx
    ├── BillingBlockedScreen.tsx  # Tela cheia exibida quando a mensalidade está vencida
    └── BillingWarningModal.tsx   # Pop-up não bloqueante 5 dias antes do vencimento
```

---

## 5. Decisões Finais

- **Valor:** R$ 95,00/mês (fixo no código, `lib/stripe/subscriptionPlan.ts`, via `price_data` inline — sem Price pré-cadastrado na Stripe).
- **Periodicidade e vencimento:** Mensal, todo dia 18. A primeira cobrança neste calendário é 18/01/2027; o ciclo de 30/12/2026 foi cancelado. O valor permanece R$ 95,00.
- **Alerta:** Pop-up não bloqueante 5 dias antes do vencimento (`components/billing/BillingWarningModal.tsx`).
- **Bloqueio por inadimplência:** Após o vencimento sem pagamento confirmado, o dashboard inteiro é substituído por uma tela amigável de cobrança (`components/billing/BillingBlockedScreen.tsx`), aplicado no layout raiz (`app/layout.tsx` via `components/billing/BillingGate.tsx`).
- **Métodos de pagamento:** Cartão e Pix, oferecidos em cada ciclo. Como a Stripe não permite débito automático recorrente via Pix, **não é usado o objeto nativo "Subscription"** — cada ciclo gera uma nova Checkout Session em modo `payment` (pagamento único de R$95), com o Customer ID reaproveitado entre ciclos para permitir cartão salvo.
- **Armazenamento do status de cobrança:** Upstash Redis (integração Vercel), não o padrão de JSON commitado no GitHub usado pelos demais dados — evita commits/redeploys a cada webhook.
- **Acesso do administrador:** Bypass via cookie, liberado por uma rota secreta (`/api/billing/admin-bypass?token=...`), para o dono do projeto continuar acessando o painel mesmo com a cobrança vencida.
- **Implementação:** ver `lib/stripe/`, `lib/billing/`, `app/api/billing/`, `app/api/stripe/webhook/`, `components/billing/`.
- **Migração do vencimento para o dia 18:** script `scripts/migrate-billing-due-date.ts` (dry-run por padrão). Produção só grava com `--apply --env=production --confirm-production=I_AUTHORIZE_PRODUCTION_BILLING_MIGRATION`.
