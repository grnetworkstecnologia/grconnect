# Instalar em um servidor

Assim os vídeos programados saem mesmo com o seu computador desligado. Você precisa de um servidor com [Docker](https://docs.docker.com/engine/install/) e de um domínio apontado para ele.

1. Coloque o projeto no servidor, copie `.env.example` para `.env` e troque o endereço:

```
BASE_URL=https://painel.seudominio.com
```

2. Inicie:

```
docker compose up -d --build
```

3. Coloque o https na frente. Com o [Caddy](https://caddyserver.com/docs/install), o arquivo `Caddyfile` fica assim:

```
painel.seudominio.com {
	reverse_proxy 127.0.0.1:8791
}
```

4. Veja o código do primeiro acesso, abra o endereço e crie a senha:

```
docker compose logs grconnect
```

## Atualizar

Baixe a versão nova por cima, mantendo o `.env`, e rode o passo 2 de novo. Os dados ficam no volume `dados`.

## Sem Docker

Rode `npm start` com o Node.js 22 ou mais novo e um serviço que o mantenha ligado, como o systemd.
