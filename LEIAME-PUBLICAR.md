# LR Consultoria HSE – publicar na Netlify

Tudo está dentro desta pasta. O que o visitante vê fica em `publicar/`. As funções do servidor
(pagamento, aviso do Stripe, mensagens) ficam em `netlify/functions/` e não ficam públicas.

```
site-netlify/
├─ netlify.toml                 configuração da Netlify
├─ publicar/
│  ├─ index.html                o site
│  └─ config.js                 URL e chave pública do Supabase (você preenche)
├─ netlify/functions/
│  ├─ checkout.mjs              cria o pagamento no Stripe (preço recalculado no servidor)
│  ├─ checkout-status.mjs       tela "compra realizada com sucesso"
│  └─ stripe-webhook.mjs        registra a compra e envia e-mail/WhatsApp
├─ netlify/lib/precos.mjs       tabela de preços do servidor
└─ supabase/schema.sql          tabelas e regras de segurança da área do cliente
```

## 1) Supabase (contas e compras dos clientes) – ~10 min
1. Crie um projeto em supabase.com.
2. *SQL Editor* > cole o `supabase/schema.sql` inteiro > **Run**.
3. *Storage* > bucket **modulos** (já criado pelo SQL) > envie as planilhas (ex.: `m01/Modulo_01.xlsx`).
   Depois, no SQL Editor, informe cada caminho: `update public.produtos set arquivo='m01/Modulo_01.xlsx' where pid='m01';`
4. *Authentication > SMTP Settings*: configure um remetente próprio (ex.: Resend). O envio padrão do Supabase tem limite muito baixo.
5. *Authentication > Email Templates > Magic Link*: no texto, use `{{ .Token }}` (código de 6 dígitos) para o cliente digitar.
6. *Authentication > URL Configuration*: em "Site URL" coloque o endereço final do site.
7. Em *Project Settings > API* copie a **Project URL** e a chave **anon public** e cole em `publicar/config.js`.
   Guarde também a chave **service_role** (secreta) para o passo 3.

## 2) Publicar na Netlify
Pelo terminal, dentro desta pasta:
```
npm install -g netlify-cli
netlify login
netlify deploy --prod
```
Na primeira vez escolha "Create & configure a new project". Esse caminho lê o `netlify.toml` e envia as funções junto.
(Arrastar a pasta no painel também pode funcionar, mas confira em *Functions* se as 3 funções apareceram; se não, use o terminal.)
O `index.html` tem ~8,5 MB: está abaixo do limite recomendado, mas não adicione arquivos grandes junto.

## 3) Variáveis de ambiente (Netlify > Site configuration > Environment variables)
Marque as chaves como secretas. Depois de cadastrar, rode `netlify deploy --prod` de novo.

| Variável | O que é |
|---|---|
| `STRIPE_SECRET_KEY` | chave secreta do Stripe (`sk_live_...`; teste com `sk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | "Signing secret" do webhook (passo 4) |
| `SUPABASE_URL` | Project URL do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service_role (secreta) |
| `SITE_URL` | endereço final, ex.: `https://www.seusite.com.br` (opcional: a Netlify já informa o endereço do site) |
| `RESEND_API_KEY`, `RESEND_FROM` | e-mail "compra realizada com sucesso" (ex.: `LR Consultoria HSE <contato@seudominio.com.br>`) |
| `WA_TOKEN`, `WA_PHONE_ID`, `WA_TEMPLATE` | WhatsApp (opcional, API oficial da Meta; precisa de modelo de mensagem aprovado com 1 variável = nome) |

## 4) Webhook no Stripe
*Developers > Webhooks > Add endpoint*:
- URL: `https://SEUSITE/api/stripe-webhook`
- Eventos: `checkout.session.completed` e `checkout.session.async_payment_succeeded` (libera o boleto quando compensa)
- Copie o "Signing secret" para `STRIPE_WEBHOOK_SECRET`.
No Stripe, ative os meios de pagamento PIX, cartão e boleto da sua conta.

## 5) Testar antes de vender (Stripe em modo de teste)
1. Abra o site, escolha um módulo, finalize a compra e pague com o cartão de teste do Stripe.
2. Confira a tela "Compra realizada com sucesso" e o e-mail recebido.
3. Clique em **Minha área**, entre com o e-mail da compra, digite o código e baixe o arquivo.
4. Só então troque para as chaves reais (`sk_live_...`) e crie o webhook do modo real.

## Acesso do gestor
Clique **3 vezes seguidas** em "HSE", no nome da empresa na barra superior, e digite a senha.

## Cuidados
- Mudou um preço no site? Mude também em `netlify/lib/precos.mjs` (o servidor cobra o valor desta tabela).
- Venda fora do Stripe (PIX direto/WhatsApp): libere no SQL Editor com
  `insert into public.compras (email,pid,stripe_session_id) values ('cliente@email.com','m01','manual-'||gen_random_uuid());`
- Nunca coloque `service_role`, `sk_...` ou `whsec_...` no `config.js` nem no `index.html`.
