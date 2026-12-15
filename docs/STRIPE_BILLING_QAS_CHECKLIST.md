# Checklist de Pendências — Cobrança Mensal via Stripe (teste em QAS)

> Acompanha a implementação registrada em `docs/STRIPE_MAINTENANCE_PLAN.md`. Este documento lista o que falta configurar e testar antes de considerar a feature pronta para produção.

---

## 1. Configuração de ambiente (bloqueante — nada funciona sem isso)

- [x] **Conta Stripe Brasil** ativa, modo teste (`acct_1TXlVb59F9NsOrEn` / easys.com.br), Pix e cartão habilitados (confirmado via `GET /v1/account`, 2026-12-12).
- [x] `STRIPE_SECRET_KEY` de teste (`sk_test_...`) gravada em **Preview** (tipo Secret) e **Development** (tipo Config, puxada para `.env.local`) via `vercel env add`, 2026-12-12.
- [x] **Stripe CLI local reautenticado** na mesma conta/sandbox do MCP (`acct_1TXlVb59F9NsOrEn`) — estava logado numa conta diferente (`acct_1TXlWO8HPH6aamGG`), corrigido com `stripe login --complete-reauth` + `stripe switch`.
- [x] **Redis (Upstash)**: descoberto que Preview e Production compartilham a **mesma instância** (`upstash-kv-teal-garden`, uma única integração Vercel) — não há banco separado. Resolvido isolando a *chave* dentro do mesmo Redis: `lib/billing/billingStore.ts` agora usa `billing:maintenance:<VERCEL_ENV>` fora de produção (`billing:maintenance` sem sufixo continua intocado em produção). Confirmado em Preview: `GET /api/billing/status` retornou cold-start (`mode: "ok"`, `dueDate` de hoje), não o registro real de produção.
- [x] **"Protection Bypass for Automation"** habilitado no projeto (`vercel project protection enable dashboard-validacao --protection-bypass`), 2026-12-14. Testado com sucesso em um deployment de Preview fresco (header `x-vercel-protection-bypass` retornou 200 em `/api/billing/status`, antes bloqueado com 302).
- [x] **Webhook da Stripe em Production, modo LIVE**: conta Stripe confirmada com capacidades live ativas (`card_payments`, `pix_payments`, `boleto_payments`, `transfers`, conta bancária Itaú verificada, `charges_enabled`/`payouts_enabled: true`) — não havia nenhum requisito pendente. Criado webhook live (`we_1Umj1259F9NsOrEnDXYbG0OS`) apontando para `https://medstock-bi.vercel.app/api/stripe/webhook`. `STRIPE_WEBHOOK_SECRET` e `STRIPE_SECRET_KEY` (chave restrita `rk_live_`, permissão apenas em Checkout Sessions — único recurso da API usado pelo código) gravados em Production via `vercel env add --force`, seguido de redeploy (`vercel --prod`). Validado em produção: `POST /api/billing/checkout` retornou uma sessão `cs_live_...` real. O webhook de teste antigo que apontava para essa mesma URL (`we_1UlYaL59F9NsOrEnpT0fn7Zs`) foi desativado.
  - [x] Localmente, `stripe listen --forward-to localhost:3000/api/stripe/webhook --events checkout.session.completed,checkout.session.async_payment_succeeded` funciona e gerou `whsec_...`, já em `.env.local`.
- [x] `BILLING_ADMIN_BYPASS_TOKEN`: testado localmente com um token gerado para QAS (token errado/ausente → 404; token correto → cookie `HttpOnly`/`Secure` setado + redirect). **Achado, ainda pendente**: a variável não existe em **nenhum** ambiente da Vercel, nem Production — hoje o dono do projeto não tem nenhuma forma de contornar o próprio bloqueio de cobrança. Decidir um valor e gravar em Production fica como pendência (seção 3).
- [x] Confirmado que as vars de Stripe/Redis vivem nos Environments corretos da Vercel (`vercel env ls`).

---

## 2. Testes funcionais a executar em QAS

- [x] **Carregamento normal**: sem nenhum registro de cobrança ainda (cold start), o dashboard abre normalmente (sem bloqueio). Confirmado em Preview (`/api/billing/status` → `mode: "ok"`) e localmente (fail-open sem Redis).
- [x] **Alerta de 5 dias / hoje**: validado visualmente (rota temporária local, removida depois) — pop-up aparece com os dois textos ("vencendo em N dias" / "vencendo hoje"), botão "Pagar agora" dispara o fetch certo.
  - [x] Fechar o pop-up (X) e confirmar que ele **não reaparece** ao renavegar na mesma sessão (sessionStorage) — confirmado.
- [x] **Pagamento com cartão** (`4242 4242 4242 4242`): testado de ponta a ponta em 2026-12-14 — dev server local + `stripe listen` forwardando para `localhost:3000/api/stripe/webhook`, usando as credenciais reais do Upstash (as mesmas de Preview/Production, isoladas pela chave `billing:maintenance:development`). Checkout concluído no navegador, webhook `checkout.session.completed` recebido (200), ciclo de cobrança avançou corretamente (`dueDate` pulou para o próximo mês).
- [x] **Pagamento com Pix**: testado do mesmo jeito, usando a página de simulação de pagamento da Stripe ("Simular digitalização" → "Authorize test payment"). `checkout.session.completed` chegou com `payment_status: paid`, ciclo avançou novamente. Confirma que o código trata corretamente tanto `checkout.session.completed` quanto `checkout.session.async_payment_succeeded`.
- [x] **Vencimento sem pagamento**: validado visualmente — tela cheia substitui o dashboard, texto e valor corretos.
  - [x] Botão "Pagar agora" funciona (testado sem Redis/produção real: dispara o fetch, mostra "Redirecionando...", e no erro mostra a mensagem amigável — ver bug corrigido na seção 1).
  - [x] "Já pagou? Verificar novamente" (reload) — testado, recarrega limpo, sem erros no console.
- [x] **Idempotência do webhook**: testado em 2026-12-14 via `stripe events resend <event_id>` — o mesmo evento reenviado retornou 200 novamente, mas o `dueDate` **não** avançou uma segunda vez (bloqueado por `processedEventIds` em `billingStore.ts`).
- [x] **Bypass do administrador**: testado localmente (ver seção 1) — token errado/ausente 404, token correto seta o cookie e redireciona. A checagem do cookie acontece antes de qualquer leitura do Redis em `BillingGate`, então o bypass funciona independente do status de cobrança (confirmado por leitura de código); o efeito visual de "destravar a tela de bloqueio de verdade" não foi testado ao vivo por depender do mesmo Redis/webhook real pendente acima.
- [x] **Assinatura do webhook**: `stripe-signature` inválida para `/api/stripe/webhook` → confirmado `400` localmente.
- [x] **Falha de infraestrutura**: confirmado localmente (sem Redis configurado) que o dashboard abre normalmente (fail-open) — **e** que `/api/billing/checkout` agora retorna erro genérico em pt-BR em vez de vazar a mensagem técnica do Redis (bug encontrado e corrigido nesta sessão, ver `app/api/billing/checkout/route.ts`).
- [x] `npm test` (101/101) e `npm run build` passando localmente após as correções.

---

## 3. Pontos abertos para decidir antes de produção

- [x] **Validação visual em navegador real (desktop)**: feita em 2026-12-12 via rota de preview temporária e local (removida após o teste). Layout, textos, botões e o reload de "Já pagou?" ok.
- [ ] **Validação visual mobile**: não foi possível forçar um viewport mobile de verdade com a ferramenta de automação de navegador disponível nesta sessão (o resize de janela não teve efeito no screenshot, em duas tentativas separadas — é uma limitação do ambiente, não vale insistir). Por inspeção de código, os dois componentes (`BillingBlockedScreen`, `BillingWarningModal`) usam `w-full max-w-md` + padding responsivo (`p-4 sm:p-6`) sem larguras fixas, o que deve se comportar bem em telas estreitas — mas isso é inferência, não um teste real. Recomendo abrir em um celular de verdade (ou DevTools do navegador local) antes de ir a produção.
- [ ] **`BILLING_ADMIN_BYPASS_TOKEN` não existe em nenhum ambiente da Vercel (nem Production)** — achado da sessão de 2026-12-12, ainda não resolvido. Decidir um valor definitivo e gravá-lo em Production via `vercel env add`, para o dono do projeto ter como contornar o próprio bloqueio se precisar.
- [x] ~~Deployment Protection (SSO) no Preview~~ — resolvido em 2026-12-14: "Protection Bypass for Automation" habilitado no projeto.
- [ ] **`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` em Production ainda é a chave de teste** (`pk_test_...`) — achado de 2026-12-14. Não é usada em nenhum lugar do código hoje (o checkout é 100% redirecionamento para a Stripe, sem Stripe.js no front), então não bloqueia nada, mas vale trocar pela `pk_live_...` por consistência ou remover se confirmado que nunca será usada.
- [x] **Indicador permanente de vencimento**: adicionado em 2026-12-14 (`components/billing/BillingDueBadge.tsx`), um badge somente leitura ("Pagamento vence em DD/MM/AAAA") na barra de abas, visível em qualquer momento do ciclo — não só nos 5 dias de aviso. Decisão explícita do usuário: só o texto informativo, sem botão de pagamento junto.
- [ ] **Ponto de entrada do primeiro pagamento (ação, não só indicador)**: o botão "Pagar agora" continua existindo apenas dentro do pop-up de aviso e da tela de bloqueio — ainda não há como o cliente antecipar o pagamento fora dessas duas janelas. Decidir se vale adicionar essa ação ao indicador acima (tornando-o clicável) ou deixar como está.
- [ ] **Feedback pós-pagamento**: o retorno do Checkout usa `?pagamento=sucesso` / `?pagamento=cancelado` na URL, mas não há nenhum toast/mensagem visual tratando esse parâmetro hoje — o usuário só percebe que deu certo quando o acesso é liberado. Decidir se vale um toast de confirmação (reaproveitando o padrão já usado em `DashboardShell.tsx`).
- [ ] **Canal de aviso além do pop-up**: conforme solicitado, o alerta é só na tela (pop-up). Confirmar que não é necessário nenhum aviso por e-mail/WhatsApp como reforço caso o cliente não abra o dashboard nos 5 dias antes do vencimento.

---

## 4. Critério de aceite para ir a produção

Só promover para produção depois que **todos os itens da seção 2** estiverem marcados e os pontos da seção 3 tiverem uma decisão registrada (mesmo que a decisão seja "deixar para depois").
