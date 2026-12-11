# Checklist de Pendências — Cobrança Mensal via Stripe (teste em QAS)

> Acompanha a implementação registrada em `docs/STRIPE_MAINTENANCE_PLAN.md`. Este documento lista o que falta configurar e testar antes de considerar a feature pronta para produção.

---

## 1. Configuração de ambiente (bloqueante — nada funciona sem isso)

- [ ] **Conta Stripe Brasil** criada/ativa (modo teste é suficiente para QAS), com **Pix habilitado** nos métodos de pagamento.
- [ ] Gerar chaves de **teste** da Stripe e preencher no ambiente de QAS:
  - [ ] `STRIPE_SECRET_KEY` (`sk_test_...`)
- [ ] **Integração de Redis (Upstash)** conectada ao projeto na Vercel (ou conta Upstash própria), com as variáveis preenchidas no ambiente de QAS:
  - [ ] `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` **ou** `KV_REST_API_URL` / `KV_REST_API_TOKEN`
  - [ ] Confirmar que é um banco **separado do de produção** (para não misturar status de cobrança de teste com o real).
- [ ] **Webhook da Stripe** registrado apontando para a URL de QAS (`https://<qas>/api/stripe/webhook`), e o `whsec_...` gerado copiado para `STRIPE_WEBHOOK_SECRET`.
  - [ ] Eventos assinados: `checkout.session.completed` e `checkout.session.async_payment_succeeded`.
- [ ] `BILLING_ADMIN_BYPASS_TOKEN` definido com um valor próprio (não usar o `test-secret-123` usado nos testes locais) e guardado só com o responsável pelo projeto.
- [ ] Confirmar que as variáveis acima estão no **Environment correto da Vercel** (Preview/QAS, não só Production), se o QAS for um deployment da própria Vercel.

---

## 2. Testes funcionais a executar em QAS

- [ ] **Carregamento normal**: sem nenhum registro de cobrança ainda (cold start), o dashboard abre normalmente (sem bloqueio).
- [ ] **Alerta de 5 dias**: forçar `dueDate` para "hoje + 5" no Redis e confirmar que o pop-up de aviso aparece, com o botão "Pagar agora" funcionando.
  - [ ] Fechar o pop-up e confirmar que ele **não reaparece** ao navegar entre páginas na mesma sessão do navegador.
- [ ] **Pagamento com cartão**: usar o cartão de teste `4242 4242 4242 4242`; confirmar que o webhook `checkout.session.completed` chega, o ciclo avança (`dueDate` empurrado para o próximo mês) e o acesso continua liberado.
- [ ] **Pagamento com Pix**: completar o Pix de teste no Checkout; confirmar que **só** `checkout.session.async_payment_succeeded` avança o ciclo (ou seja, testar também que, se o Pix de teste **não** for concluído, o `checkout.session.completed` isolado **não** desbloqueia nada).
- [ ] **Vencimento sem pagamento**: forçar `dueDate` para "hoje - 1" no Redis; confirmar que a tela inteira é substituída pela mensagem amigável de cobrança, em qualquer página do dashboard.
  - [ ] Confirmar que o botão "Pagar agora" da tela de bloqueio funciona.
  - [ ] Confirmar que "Já pagou? Verificar novamente" recarrega a página.
- [ ] **Idempotência do webhook**: reenviar o mesmo evento (`stripe events resend <id>` ou reenvio pelo Dashboard da Stripe) e confirmar que o ciclo **não** avança duas vezes.
- [ ] **Bypass do administrador**:
  - [ ] Token errado em `/api/billing/admin-bypass?token=...` → 404.
  - [ ] Token correto → cookie definido, acesso liberado mesmo com `dueDate` vencida.
  - [ ] Em outro navegador/aba anônima (sem o cookie), confirmar que o bloqueio continua valendo normalmente.
- [ ] **Assinatura do webhook**: enviar uma requisição com `stripe-signature` inválida para `/api/stripe/webhook` e confirmar resposta `400` (garante que o corpo bruto está sendo validado corretamente).
- [ ] **Falha de infraestrutura**: remover temporariamente as credenciais do Redis em QAS e confirmar que o dashboard **continua abrindo normalmente** (falha aberta), em vez de quebrar — já verificado localmente, mas vale confirmar também em QAS.
- [ ] `npm test` e `npm run build` passando no ambiente de QAS (sanity check de que nada ficou amarrado a variáveis locais).

---

## 3. Pontos abertos para decidir antes de produção

- [ ] **Ponto de entrada do primeiro pagamento**: hoje só existe botão "Pagar agora" dentro do pop-up de aviso e da tela de bloqueio. Não há um botão "Plano & Manutenção" sempre visível no dashboard (como o plano original previa). Decidir se isso é suficiente ou se vale adicionar um atalho permanente no header.
- [ ] **Feedback pós-pagamento**: o retorno do Checkout usa `?pagamento=sucesso` / `?pagamento=cancelado` na URL, mas não há nenhum toast/mensagem visual tratando esse parâmetro hoje — o usuário só percebe que deu certo quando o acesso é liberado. Decidir se vale um toast de confirmação (reaproveitando o padrão já usado em `DashboardShell.tsx`).
- [ ] **Canal de aviso além do pop-up**: conforme solicitado, o alerta é só na tela (pop-up). Confirmar que não é necessário nenhum aviso por e-mail/WhatsApp como reforço caso o cliente não abra o dashboard nos 5 dias antes do vencimento.
- [ ] **Validação visual em navegador real**: os fluxos foram validados via `curl`/testes automatizados; ainda falta um clique-a-clique visual (desktop e mobile) das duas telas novas (`BillingBlockedScreen`, `BillingWarningModal`) para revisar espaçamento, responsividade e legibilidade.

---

## 4. Critério de aceite para ir a produção

Só promover para produção depois que **todos os itens da seção 2** estiverem marcados e os pontos da seção 3 tiverem uma decisão registrada (mesmo que a decisão seja "deixar para depois").
