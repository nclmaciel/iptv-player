## Estrutura

```text
web/    site, servidor local, Worker e testes
roku/   canal SceneGraph/BrightScript + zip de sideload
```

## Deep Linking (roku://...)

O canal suporta deep linking para abrir conteúdo diretamente sem passar pela tela inicial:

- **URL direta**: `roku://?contentId=2&mediatype=live` - toca o canal Mux de demonstração sem depender de playlist.
- **Busca por ID**: o canal procura o conteúdo pelo `contentId` em qualquer categoria (live, movie, series).
- **Abrindo diretamente**: o canal abre o player imediatamente, sem mostrar a tela de configuração ou o catálogo.

## Playlist de demonstração

Para testar sem ter playlist própria, o site publica uma playlist de demonstração com conteúdo público e livre:

- **M3U**: `https://noxplayer-web.vercel.app/demo/demo.m3u`
- **Xtream API**: `https://noxplayer-web.vercel.app/get.php?username=demo&password=demo&type=m3u_plus`

O catálogo da demo é editável em `web/api/demo-catalog.js`; os endpoints ficam em `web/api/` e o roteamento em `web/vercel.json`.

## Como usar o deep linking

1. Cole uma URL do tipo `roku://?contentId=2&mediatype=live` na tela do canal.
2. O canal abre diretamente o canal Mux de demonstração (no caso, o canal "Teste Ao Vivo 24h").
3. Para testar com filmes ou séries, use IDs como `roku://?contentId=11&mediatype=movie`.

## Como testar sem ter playlist própria

Para testar o canal sem ter playlist própria, o site publica uma playlist de demonstração com conteúdo público e livre:

```
https://noxplayer-web.vercel.app/get.php?username=demo&password=demo&type=m3u_plus
```

Ou direto a API (que é o que o canal usa):

```
https://noxplayer-web.vercel.app/player_api.php?username=demo&password=demo
```

Conteúdo oferecido: 4 canais HLS (testes Mux/Apple/Akamai), 4 filmes `.mp4` (Big Buck Bunny, Sintel, Jellyfish) e 1 série com 3 episódios. Para trocar o catálogo, edite `web/api/demo-catalog.js`.