# Nox Player — Cloudflare Worker

Proxy HTTP e de streaming usado pela versao hospedada do Nox Player.

## O que ele faz

- `GET /raw?url=...`: encaminha M3U, EPG, JSON Xtream, imagens e outros
  arquivos sem alterar o corpo.
- `GET /proxy?url=...`: encaminha streams, preserva `Range`, reconecta MPEG-TS
  interrompido e reescreve manifestos HLS para que seus segmentos passem pelo
  mesmo proxy.
- `GET /health`: verifica se o Worker esta no ar.

O catalogo nao e processado aqui: cada visitante baixa e indexa a propria
playlist no navegador.

## Desenvolvimento local

```bash
cd worker
npm install
npm run dev
```

Para testar contra o servidor local, use `http://127.0.0.1:8787`.

## Publicacao

```bash
cd worker
npx wrangler login
npx wrangler deploy
```

A URL gerada tera o formato
`https://nox-player-proxy.<subdomain>.workers.dev`.

Depois da publicacao, defina `ALLOWED_ORIGINS` com a URL da Vercel:

```bash
npx wrangler secret put ALLOWED_ORIGINS
```

O valor deve ser a origem exata, sem barra final, por exemplo:

```text
https://nox-player.vercel.app
```

## Limites do plano gratuito

- 100.000 requisicoes por dia;
- 128 MB de memoria por isolate;
- 10 ms de CPU por requisicao;
- sem limite de duracao enquanto o cliente continua recebendo a resposta;
- sem cobranca de egress.

O Worker apenas encaminha bytes. O parser da playlist roda no navegador.
