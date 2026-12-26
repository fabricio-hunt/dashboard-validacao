# Relatório de validação — vencimento da manutenção no dia 18

Data da validação: 26/12/2026.

## Diagnóstico

A cobrança de manutenção **não usa** Stripe Subscriptions. Cada ciclo abre um Checkout `mode: payment` de R$ 95,00. O vencimento vive no Redis (`billing:maintenance` em produção).

## Auditoria de produção (somente leitura, 26/12/2026)

`GET https://medstock-bi.vercel.app/api/billing/status`:

```json
{"mode":"warning","dueDate":"2026-12-30","daysUntilDue":4}
```

Registro Redis `billing:maintenance`:

- `status`: `pending`
- `dueDate`: `2026-12-30`
- `paidThroughDueDate`: `null`
- `lastPaymentAt`: `null`
- `processedEventCount`: `0`
- Checkout associado: sessão live ainda gravada em `lastCheckoutSessionId`
- `updatedAt`: `2026-12-15T01:13:39.644Z`

Classificação: ciclo de 30/12/2026 em aberto, aviso de 5 dias já ativo. Nenhum pagamento confirmado neste ciclo.

Stripe CLI local está no sandbox de teste; a listagem live de Subscriptions/Checkouts de produção ficou para o cutover autorizado. No modo teste, `subscriptions.list` retornou 0 assinaturas e os Checkouts existentes são `mode: payment` de R$ 95,00.

## Código preparado

- `DUE_DAY_OF_MONTH = 18`
- Valor permanece `9500` centavos
- Webhook ignora pagamento cujo `metadata.dueDate` não é o ciclo vigente
- Script `scripts/migrate-billing-due-date.ts` em dry-run por padrão

## QAS

- `npm test`: 105/105
- `npx tsc --noEmit`: ok
- Redis `billing:maintenance:development` migrado para `dueDate=2027-01-18`
- Segunda execução: `already_migrated`
- Redis de produção permaneceu `dueDate=2026-12-30`
- `GET http://localhost:3000/api/billing/status`: `{"mode":"ok","dueDate":"2027-01-18","daysUntilDue":23}`
- Badge local: `Pagamento vence em 18/01/2027`
- Checkout de teste: `amount_total=9500`, `metadata.dueDate=2027-01-18`
- Produção pública continua em `dueDate=2026-12-30` até deploy + migração autorizados

## Cutover de produção (autorizado em 26/12/2026)

- Redis `billing:maintenance`: `dueDate` saiu de `2026-12-30` para `2027-01-18`, `status` permaneceu `pending`, `paidThroughDueDate` e `lastPaymentAt` continuam nulos. Segunda leitura confirmou `updatedAt=2026-12-26T16:55:17.834Z`.
- Deploy de produção: `dpl_2nWBnmkHxyViqgbcUA8uJPVxocC2`, alias `https://medstock-bi.vercel.app`.
- `GET https://medstock-bi.vercel.app/api/billing/status`: `{"mode":"ok","dueDate":"2027-01-18","daysUntilDue":23}`.
- Dashboard de produção aberto, sem aviso de 5 dias e sem bloqueio. O badge mostra `Pagamento vence em 18/01/2027`.
- Valor no código e no Checkout de QAS: R$ 95,00 (`9500` centavos).

## Checkout antigo

A sessão live gravada em `lastCheckoutSessionId` não pôde ser expirada desta máquina: a chave local é de teste e a Stripe CLI está no sandbox. A chave live de produção não pode ser baixada da Vercel. O webhook já implantado ignora um pagamento cujo `metadata.dueDate` não seja `2027-01-18`.

## Monitoramento

- 26/12/2026: cutover confirmado, acesso liberado.
- 13/01/2027: início do aviso de 5 dias.
- 18/01/2027: vencimento esperado, um Checkout de R$ 95,00.
- Após pagamento: próximo vencimento `2027-02-18`.
- 19/01/2027 sem pagamento: bloqueio.

O pagamento de 18/01/2027 ainda não ocorreu. Não há outro registro de cobrança para migrar.
