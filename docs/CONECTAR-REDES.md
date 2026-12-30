# Conectar as redes

Faça uma rede por vez. Depois de mudar o `.env`, pare e inicie o painel de novo.

**Endereço de retorno:** é sempre o endereço do painel mais `/callback`.

- No seu computador: `http://127.0.0.1:8791/callback` (só o YouTube aceita)
- No seu domínio: `https://painel.seudominio.com/callback` (todas)

Coloque esse endereço, idêntico, no aplicativo de cada rede. Os nomes dos menus podem mudar, então vale abrir o guia oficial junto.

## YouTube

1. No [Google Cloud](https://console.cloud.google.com), crie um projeto e ative a **YouTube Data API v3**.
2. Configure a tela de consentimento e adicione seu e-mail como usuário de teste.
3. Crie uma credencial **ID do cliente OAuth**, tipo **Aplicativo da Web**, com o endereço de retorno.
4. Preencha `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.

Com o aplicativo em modo de teste, o Google encerra o acesso a cada 7 dias. Para não reconectar toda semana, mude para **Em produção** e conecte de novo. [Guia oficial](https://support.google.com/cloud/answer/15549945)

## Instagram

Precisa de conta profissional ligada a uma Página do Facebook e do painel em um domínio com https, porque a Meta busca o vídeo nesse endereço.

1. Em [Meta for Developers](https://developers.facebook.com), crie um aplicativo do tipo Empresa.
2. Adicione o **Login do Facebook para Empresas** e cadastre o endereço de retorno.
3. Crie uma configuração com as permissões `instagram_basic`, `instagram_content_publish` e `pages_read_engagement`.
4. Preencha `IG_CLIENT_ID`, `IG_CLIENT_SECRET` e `IG_CONFIG_ID`.

Para contas suas, o acesso padrão costuma bastar. Para contas de outras pessoas, a Meta pode exigir análise do aplicativo. [Guia oficial](https://developers.facebook.com/docs/instagram-platform/content-publishing/)

**Meta Ads (opcional):** crie outra configuração com `ads_read` e preencha `ADS_CONFIG_ID`.

## LinkedIn

1. Em [LinkedIn Developers](https://developer.linkedin.com), crie um aplicativo.
2. Em **Products**, adicione **Share on LinkedIn** e **Sign In with LinkedIn using OpenID Connect**.
3. Cadastre o endereço de retorno e preencha `LI_CLIENT_ID` e `LI_CLIENT_SECRET`.

O acesso vence em cerca de 60 dias e precisa ser renovado em Contas. O LinkedIn aposenta versões antigas: se ele recusar a versão, atualize `LI_VERSION`. [Versões](https://learn.microsoft.com/en-us/linkedin/marketing/versioning)

## TikTok

1. Em [TikTok for Developers](https://developers.tiktok.com), crie um aplicativo com **Login Kit** e **Content Posting API**.
2. Peça as permissões `user.info.basic`, `user.info.profile` e `video.upload`.
3. Cadastre o endereço de retorno e preencha `TT_CLIENT_KEY` e `TT_CLIENT_SECRET`.
4. Para testar antes da aprovação, use o modo **Sandbox** e adicione sua conta.

O vídeo chega nas notificações do app do TikTok. Você cola a legenda e publica por lá. O TikTok limita a 5 vídeos esperando ao mesmo tempo.
