# Nox Player

Player de IPTV em que **o usuário informa a própria playlist**. Não existe
playlist padrão, conteúdo embutido, conta nem coleta de dados: a URL digitada
fica somente no aparelho.

O projeto tem **duas versões independentes**, cada uma na sua pasta, com
instruções próprias:

| Versão | Pasta | Como se usa | Documentação |
|---|---|---|---|
| **Web** (navegador) | [`web/`](web/README.md) | Site publicado, ou `npm start` na máquina | [`web/README.md`](web/README.md) |
| **Roku TV** (canal nativo) | [`roku/`](roku/README.md) | Sideload do `.zip` no modo desenvolvedor | [`roku/README.md`](roku/README.md) |

As duas seguem as mesmas regras de produto: filtro de conteúdo adulto,
títulos sem ano, busca e reprodução direto do provedor escolhido pelo usuário.

## Versão web

```bash
cd web
npm install     # se ainda não houver node_modules
npm start       # http://127.0.0.1:4300
npm test        # 159 testes
```

O site publicado sai de `web/public/` (o `vercel.json` e o `.vercelignore`
ficam em `web/`); o proxy CORS é o Worker em `web/worker/`.

Páginas legais publicadas junto com o site:

```
https://noxplayer-web.vercel.app/legal/privacy
https://noxplayer-web.vercel.app/legal/terms
https://noxplayer-web.vercel.app/legal/about
```

## Versão Roku

Pacote pronto: [`roku/nox-player-roku.zip`](roku/nox-player-roku.zip).

1. Ativar o **modo desenvolvedor** na TV e anotar o IP.
2. No PC, abrir `http://<ip-da-tv>/` e enviar o `.zip` em *Upload*.
3. Abrir o canal **Nox Player** e informar a URL da playlist.

Passo a passo completo (incluindo como recriar o pacote) em
[`roku/README.md`](roku/README.md).

## Modo demonstração

Para testar sem ter playlist própria, o site publica uma playlist de
demonstração — só conteúdo público e livre (nenhum vídeo é hospedado por nós):

| Versão | URL |
|---|---|
| Web (M3U) | `https://noxplayer-web.vercel.app/demo/demo.m3u` |
| Roku (Xtream) | `https://noxplayer-web.vercel.app/get.php?username=demo&password=demo&type=m3u_plus` |

O catálogo da demo é editável em `web/api/demo-catalog.js`; os endpoints ficam
em `web/api/` e o roteamento em `web/vercel.json`.

## Estrutura

```
web/    site, servidor local, Worker, API de demonstração e testes
roku/   canal SceneGraph/BrightScript + zip de sideload
```

Cada pasta é autossuficiente: dá para trabalhar e publicar em uma sem tocar
na outra. O que é comum às duas versões é a regra de negócio (sem playlist
padrão, sem conteúdo adulto), não o código — o Roku não roda JavaScript.
