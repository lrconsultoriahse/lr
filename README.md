# LR Consultoria HSE

Site de vendas dos módulos (planilhas) de gestão de HSE da LR Consultoria, com checkout pelo Stripe (PIX, cartão e boleto) e área do cliente para baixar os módulos comprados.

## Tecnologias
- Página estática em `publicar/index.html` (sem etapa de build)
- Netlify Functions (`netlify/functions/`) para o checkout, a tela de status e o webhook do Stripe
- Supabase para login por código e para os arquivos dos módulos (`supabase/schema.sql`)
- Resend (e-mail) e WhatsApp Cloud API (opcional) para confirmações

## Rodar localmente
```
netlify dev
```

## Configuração
Veja `LEIAME-PUBLICAR.md` para o passo a passo: Supabase, variáveis de ambiente (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM`, opcionais do WhatsApp) e o webhook do Stripe.
