# Checklist de Pendências — Cobrança Mensal via Stripe (teste em QAS)

> Acompanha a implementação registrada em `docs/STRIPE_MAINTENANCE_PLAN.md`. Este documento lista o que falta configurar e testar antes de considerar a feature pronta para produção.

---

## 1. Configuração de ambiente (bloqueante — nada funciona sem isso)

- [x] **Conta Stripe Brasil** ativa, modo teste (`acct_1TXlVb59F9NsOrEn` / easys.com.br), Pix e cartão habilitados (confirmado via `GET /v1/account`, 2026-12-12).
- [x] `STRIPE_SECRET_KEY` de teste (`sk_test_...`) gravada em **Preview** (tipo Secret) e **Development** (tipo Config, puxada para `.env.local`) via `vercel env add`, 2026-12-12.
- [x] **Stripe CLI local reautenticado** na mesma conta/sandbox do MCP (`acct_1TXlVb59F9NsOrEn`) — estava logado numa conta diferente (`acct_1TXlWO8HPH6aamGG`), corrigido com `stripe login --complete-reauth` + `stripe switch`.
- [x] **Redis (Upstash)**: descoberto que Preview e Production compartilham a **mesma instância** (`upstash-kv-teal-garden`, uma única integração Vercel) — não há banco separado. Resolvido isolando a *chave* dentro do mesmo Redis: `lib/billing/billingStore.ts` agora usa `billing:maintenance:<VERCEL_ENV>` fora de produção (`billing:maintenance` sem sufixo continua intocado em produção). Confirmado em Preview: `GET /api/billing/status` retornou cold-start (`mode: "ok"`, `dueDate` de hoje), não o registro real de produção.
- [ ] **Webhook da Stripe** registrado apontando para a URL de QAS/Preview — **bloqueado**: o Preview da Vercel está atrás de Deployment Protection (SSO), que rejeita a entrega de webhooks reais da Stripe (confirmado: `curl` nu retorna 302; só o navegador autenticado passa). Precisa de "Protection Bypass for Automation" nas configurações do projeto (Settings → Deployment Protection) antes de registrar o webhook — ação pendente, decidida por enquanto como **não prioritária** (ver item 2).
  - [x] Localmente, `stripe listen --forward-to localhost:3000/api/stripe/webhook --events checkout.session.completed,checkout.session.async_payment_succeeded` funciona e gerou `whsec_...`, já em `.env.local`.
- [x] `BILLING_ADMIN_BYPASS_TOKEN`: testado localmente com um token gerado para QAS (token errado/ausente → 404; token correto → cookie `HttpOnly`/`Secure` setado + redirect). **Achado**: a variável não existe em **nenhum** ambiente da Vercel, nem Production — hoje o dono do projeto não tem nenhuma forma de contornar o próprio bloqueio de cobrança. Decidir um valor e gravar em Production fica como pendência (seção 3).
- [x] Confirmado que as vars de Stripe/Redis vivem nos Environments corretos da Vercel (`vercel env ls`).

---

## 2. Testes funcionais a executar em QAS

- [x] **Carregamento normal**: sem nenhum registro de cobrança ainda (cold start), o dashboard abre normalmente (sem bloqueio). Confirmado em Preview (`/api/billing/status` → `mode: "ok"`) e localmente (fail-open sem Redis).
- [x] **Alerta de 5 dias / hoje**: validado visualmente (rota temporária local, removida depois) — pop-up aparece com os dois textos ("vencendo em N dias" / "vencendo hoje"), botão "Pagar agora" dispara o fetch certo.
  - [x] Fechar o pop-up (X) e confirmar que ele **não reaparece** ao renavegar na mesma sessão (sessionStorage) — confirmado.
- [ ] **Pagamento com cartão** (`4242 4242 4242 4242`): **bloqueado** — precisa do webhook real chegando no Preview, e o Preview está atrás de Deployment Protection (ver seção 1). Pendente até resolver o bypass ou testar em um ambiente sem proteção.
- [ ] **Pagamento com Pix**: mesmo bloqueio acima.
- [x] **Vencimento sem pagamento**: validado visualmente — tela cheia substitui o dashboard, texto e valor corretos.
  - [x] Botão "Pagar agora" funciona (testado sem Redis/produção real: dispara o fetch, mostra "Redirecionando...", e no erro mostra a mensagem amigável — ver bug corrigido na seção 1).
  - [x] "Já pagou? Verificar novamente" (reload) — testado, recarrega limpo, sem erros no console.
- [ ] **Idempotência do webhook**: pendente (depende do bypass de Deployment Protection).
- [x] **Bypass do administrador**: testado localmente (ver seção 1) — token errado/ausente 404, token correto seta o cookie e redireciona. A checagem do cookie acontece antes de qualquer leitura do Redis em `BillingGate`, então o bypass funciona independente do status de cobrança (confirmado por leitura de código); o efeito visual de "destravar a tela de bloqueio de verdade" não foi testado ao vivo por depender do mesmo Redis/webhook real pendente acima.
- [x] **Assinatura do webhook**: `stripe-signature` inválida para `/api/stripe/webhook` → confirmado `400` localmente.
- [x] **Falha de infraestrutura**: confirmado localmente (sem Redis configurado) que o dashboard abre normalmente (fail-open) — **e** que `/api/billing/checkout` agora retorna erro genérico em pt-BR em vez de vazar a mensagem técnica do Redis (bug encontrado e corrigido nesta sessão, ver `app/api/billing/checkout/route.ts`).
- [x] `npm test` (101/101) e `npm run build` passando localmente após as correções.

---

## 3. Pontos abertos para decidir antes de produção

- [x] **Validação visual em navegador real (desktop)**: feita em 2026-12-12 via rota de preview temporária e local (removida após o teste). Layout, textos, botões e o reload de "Já pagou?" ok.
- [ ] **Validação visual mobile**: não foi possível forçar um viewport mobile de verdade com a ferramenta de automação de navegador disponível nesta sessão (o resize de janela não teve efeito no screenshot, em duas tentativas separadas — é uma limitação do ambiente, não vale insistir). Por inspeção de código, os dois componentes (`BillingBlockedScreen`, `BillingWarningModal`) usam `w-full max-w-md` + padding responsivo (`p-4 sm:p-6`) sem larguras fixas, o que deve se comportar bem em telas estreitas — mas isso é inferência, não um teste real. Recomendo abrir em um celular de verdade (ou DevTools do navegador local) antes de ir a produção.
- [ ] **`BILLING_ADMIN_BYPASS_TOKEN` não existe em nenhum ambiente da Vercel (nem Production)** — achado desta sessão (seção 1/2). Decidir um valor definitivo e gravá-lo em Production via `vercel env add`, para o dono do projeto ter como contornar o próprio bloqueio se precisar.
- [ ] **Deployment Protection (SSO) no Preview**: bloqueia a entrega de webhooks reais da Stripe, então os testes de cartão, Pix e idempotência de webhook (seção 2) ficaram pendentes. Decidir entre habilitar "Protection Bypass for Automation" nas configurações do projeto (Settings → Deployment Protection) para testar em Preview, ou validar isso só depois, direto em produção.
- [ ] **Ponto de entrada do primeiro pagamento**: hoje só existe botão "Pagar agora" dentro do pop-up de aviso e da tela de bloqueio. Não há um botão "Plano & Manutenção" sempre visível no dashboard (como o plano original previa). Decidir se isso é suficiente ou se vale adicionar um atalho permanente no header.
- [ ] **Feedback pós-pagamento**: o retorno do Checkout usa `?pagamento=sucesso` / `?pagamento=cancelado` na URL, mas não há nenhum toast/mensagem visual tratando esse parâmetro hoje — o usuário só percebe que deu certo quando o acesso é liberado. Decidir se vale um toast de confirmação (reaproveitando o padrão já usado em `DashboardShell.tsx`).
- [ ] **Canal de aviso além do pop-up**: conforme solicitado, o alerta é só na tela (pop-up). Confirmar que não é necessário nenhum aviso por e-mail/WhatsApp como reforço caso o cliente não abra o dashboard nos 5 dias antes do vencimento.

---

## 4. Critério de aceite para ir a produção

Só promover para produção depois que **todos os itens da seção 2** estiverem marcados e os pontos da seção 3 tiverem uma decisão registrada (mesmo que a decisão seja "deixar para depois").
