# GRConnect

Painel simples, em português, para organizar e programar seus vídeos no Instagram, YouTube, LinkedIn e TikTok. Roda no seu computador ou no seu servidor, sem mensalidade do painel.

![Tela do GRConnect com dados de exemplo](docs/tela.png)

## Veja funcionando em 1 minuto

Você só precisa do [Node.js](https://nodejs.org) 22 ou mais novo.

1. Baixe o projeto (botão verde **Code**, depois **Download ZIP**) e abra a pasta.
2. Abra o terminal nessa pasta e rode:

```
npm run demo
```

3. Abra http://127.0.0.1:8791

A demonstração usa contas e números inventados. Nada é publicado e tudo some quando você fecha.

## O que ele faz

| Rede | O que funciona hoje | O que você precisa |
|---|---|---|
| YouTube | Publica e programa vídeos | Aplicativo no Google Cloud |
| Instagram | Publica e programa Reels em conta profissional | Aplicativo na Meta e domínio com https |
| LinkedIn | Publica e programa vídeos no perfil pessoal | Aplicativo no LinkedIn e domínio com https |
| TikTok | Envia o vídeo ao app. **Você cola a legenda e publica por lá** | Aplicativo no TikTok e domínio com https |
| Facebook | Só organiza rascunhos, ainda não publica | |
| Meta Ads | Mostra gasto, cliques e vendas, só leitura | O mesmo aplicativo da Meta |

Também tem marcas separadas, rascunho e aprovação, histórico e proteção contra publicar o mesmo vídeo duas vezes.

## Usar de verdade

1. Copie `.env.example` para `.env` e troque as marcas pelas suas.
2. Rode `npm start` e abra http://127.0.0.1:8791
3. No primeiro acesso, digite o código que apareceu no terminal e crie sua senha.
4. Conecte as redes seguindo [docs/CONECTAR-REDES.md](docs/CONECTAR-REDES.md).

O envio programado só acontece com o GRConnect ligado. Para funcionar com o computador desligado, instale em um servidor: [docs/SERVIDOR.md](docs/SERVIDOR.md).

## Bom saber

- Cada pessoa cria os próprios aplicativos nas redes. Essa é a parte mais demorada, e as redes podem mudar as regras.
- O horário é sempre o de Brasília.
- Se o painel ficar desligado e o horário passar há mais de 1 hora, o vídeo não sai sozinho. Você publica pelo botão.
- Seus vídeos, contas e senha ficam na pasta `dados`. Faça cópia dela e nunca publique essa pasta nem o `.env`.
- Esqueceu a senha? Pare o painel, apague `dados/login.json` e abra de novo para receber outro código.

## Quer ir além?

O GRConnect cuida da publicação. Para criar textos, ideias e atendimento com IA, conheça o **[GR Squad](https://grnetworkstecnologia.cloud/grsquad/)**: 12 assistentes de IA prontos para o seu negócio, com aulas em vídeo. É um curso pago e separado. O GRConnect funciona sem ele.

## Para quem programa

Node puro, sem dependências. `npm test` roda os testes, sem acessar as redes. Encontrou uma falha de segurança? Leia [SECURITY.md](SECURITY.md).

## Licença

Copyright (C) 2026 GRNetworks Tecnologia. Licença [AGPL-3.0](LICENSE): pode usar, estudar, mudar e distribuir, inclusive no seu negócio. Se distribuir uma versão modificada ou oferecê-la a outras pessoas pela internet, o código dela também precisa ficar aberto sob a mesma licença. O programa vem sem garantia.

Projeto independente, sem vínculo com Meta, Google, LinkedIn ou TikTok.
