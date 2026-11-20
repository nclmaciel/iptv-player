# Nox Player para Roku TV

Canal nativo (SceneGraph + BrightScript) que toca a playlist de IPTV do
**próprio usuário**. Igual à versão web: **não existe playlist padrão nem
embutida** — na primeira abertura o canal pede a URL, e ela fica salva apenas
na TV (registro do aparelho, nunca em servidor).

> O canal é a origem do projeto, não um cópia da web: ele não usa navegador,
> HTML, Cloudflare Worker nem M3U baixada na TV.

## Como instalar na TV (sideload)

1. **Ativar o modo desenvolvedor**: no controle, aperte
   `Início 2020 1480` (ou **Início → Configurações → Sistema → Modo
   desenvolvedor → Ativar** e aceitar o termo). Anote o **IP da TV** que
   aparece na tela e defina uma senha de desenvolvedor (ex.: `rokudev`).
2. **Instalar**: abra no navegador do PC
   `http://<IP-DA-TV>:80` e em *Upload* selecione o arquivo
   `roku/nox-player-roku.zip`. Aguarde terminar (poucos segundos).
   Alternativa: `zipinfo -1 roku/nox-player-roku.zip` confirma o conteúdo;
   `http://<IP-DA-TV>/plugin_install` também instala por formulário.
3. **Abrir**: o canal aparece na tela inicial como **Nox Player**.

Quer instalar a partir do celular (ou qualquer aparelho)? O mesmo arquivo
está publicado em:

```
https://noxplayer-web.vercel.app/downloads/nox-player-roku.zip
```

> **Reinstalando o mesmo canal:** o Roku recusa um pacote com versão
> idêntica à já instalada ("Install Failure: identical version"). Antes de
> reinstalar, suba `build_version` (ou `minor_version`) no `manifest` e gere
> o zip de novo.

Se a TV reclamar de assinatura/versão, confira em
`http://<IP-DA-TV>/` se o pacote termina com "Install Success" e rode
`http://<IP-DA-TV>:8080/` para depurar com telnet
(`telnet <IP-DA-TV> 8085` mostra o console do canal).

## Gerar o `.pkg` assinado (Streaming Store)

O `.zip` serve só para sideload. A loja da Roku aceita **apenas** o `.pkg`
assinado, e a assinatura é feita pelo hardware de um Roku em modo
desenvolvedor — não existe como gerar o `.pkg` fora de um aparelho.

1. **Uma vez por aparelho**, gere a chave de assinatura (telnet na porta
   8080) e guarde o **Dev ID** e a **senha** que aparecerem:

   ```powershell
   telnet <IP-DA-TV> 8080
   genkey
   ```

2. **Empacote** com o script (instala o zip, assina e baixa o `.pkg`):

   ```powershell
   .\package.ps1 -DeviceIp <IP-DA-TV> -Password (Read-Host -AsSecureString)
   ```

   Saída: `roku/NoxPlayer.pkg`. É esse arquivo que sobe no
   [Roku Developer Dashboard](https://developer.roku.com/).

   Para uma versão nova, suba `major_version`/`minor_version`/`build_version`
   no `manifest` e rode o mesmo comando (não rode `genkey` de novo: a chave
   antiga preserva os dados de registro de quem já instalou).

O `.pkg` também pode ser baixado pela interface `http://<IP-DA-TV>/` →
*Packager* → *Package* → link roxo do pacote.

## Primeira execução

O canal abre em uma tela pedindo a **URL da playlist do seu provedor** no
formato Xtream:

```
http://servidor:8080/get.php?username=SEU_USUARIO&password=SUA_SENHA&type=m3u_plus
```

Ou direto a API (também serve):

```
http://servidor:8080/player_api.php?username=SEU_USUARIO&password=SUA_SENHA
```

O canal valida a conta com `user_info`, baixa as listas
(`get_live_categories`, `get_live_streams`, `get_vod_streams`,
`get_series`) e monta três faixas: **Ao Vivo**, **Filmes** e **Séries**.

## O que está implementado

- **Sem playlist padrão**: a URL é sempre a do usuário, fica só na TV.
- **Sem conteúdo adulto**: categorias e títulos com palavras adultas são
  descartados (mesma regra do player web), e itens marcados `is_adult` pelo
  provedor também.
- **Títulos sem ano**: `(2018)` e `[4K]` no fim do nome são removidos.
- **Sem duplicatas**: dentro de cada lista, um título só aparece uma vez.
- **Buscar** (botão no topo): procura em canais, filmes e séries.
- **Detalhe** de filme e série com sinopse, gênero, ano, nota e lista de
  episódios (temporada/episódio em ordem).
- **Player HLS primeiro**: o Roku toca HLS nativamente; para cada título o
  canal monta **várias URL possíveis** (HLS, caminho sem extensão, TS) e
  tenta a próxima quando uma falha, mostrando o código de erro ao esgotar.
- **Voltar sempre volta**: sai do player para o detalhe/catálogo, do detalhe
  para o início — nunca direto para a tela inicial da TV.

## Testar sem ter playlist própria (modo demonstração)

O projeto publica um servidor **Xtream de demonstração** (função serverless em
`web/api/`), com streams públicos e livres — serve para testar o canal, tirar
as capturas de tela da loja e verificar o player sem usar playlist de
terceiros. Não é playlist padrão: o canal continua pedindo a URL, e nenhum
conteúdo é hospedado por nós.

```
https://noxplayer-web.vercel.app/get.php?username=demo&password=demo&type=m3u_plus
```

Ou direto a API (que é o que o canal usa):

```
https://noxplayer-web.vercel.app/player_api.php?username=demo&password=demo
```

Conteúdo oferecido: 4 canais HLS (testes Mux/Apple/Akamai), 4 filmes
`.mp4` (Big Buck Bunny, Sintel, Jellyfish) e 1 série com 3 episódios. Para
trocar o catálogo, edite `web/api/demo-catalog.js`.

A mesma demonstração existe em M3U para a versão web, em
`https://noxplayer-web.vercel.app/demo/demo.m3u`.

Para conferir os endpoints sem depender do deploy:

```bash
node tools/demo-probe.cjs
```

## O que depende do provedor

- O canal fala **HTTP puro** com o servidor de IPTV (a TV precisa estar na
  mesma rede ou alcançar o host pela internet).
- O Roku **não reproduz MPEG-TS cru** (`.ts`) nem RTMP: a faixa "Ao Vivo"
  só toca em painéis que servem **HLS** (`.m3u8`). O canal tenta HLS antes,
  mas se o provedor só entregar TS, o canal avisa. Filmes e séries (`.mp4`)
  normalmente funcionam.
- A maioria dos painéis Xtream expõe `player_api.php`; a URL do `get.php`
  da M3U serve igualmente, porque o canal só extrai host, usuário e senha.

## Estrutura

```
roku/manifest                 # versão, resolução, ícones e splash
roku/images/*.png             # ícones (foco/lateral) e telas de splash
roku/source/main.brs          # ponto de entrada (roSGScreen)
roku/components/MainScene.*   # raiz da cena
roku/components/MainView.*    # telas: config, início, busca, detalhe
roku/components/ApiTask.*     # downloads em thread separada (JSON/erros)
roku/components/PosterItem.*  # cartaz da faixa (capa ou iniciais)
roku/components/PlayerView.*  # vídeo em tela cheia
roku/components/util.brs      # funções compartilhadas
roku/package.ps1              # gera o .pkg assinado pelo aparelho
```

Sobre os ícones: o canal só aparece com imagem na tela inicial porque o
`manifest` aponta `mm_icon_focus_*`/`mm_icon_side_*` e os
`splash_screen_*`.

> Grupo (`Group`) **não** tem campos `width`/`height` — eles existem em
> `Scene`, `Rectangle`, `Label`, `Poster`, listas. Tentar defini-los num
> `Group` mata o componente e o canal "não abre". Por isso as views usam
> coordenadas absolutas (1280x720) e o `rowItemSize` define o tamanho dos
> cartazes.

## Gerar o pacote de novo

O canal é 100% texto: não há build. Para recriar
`roku/nox-player-roku.zip`, a partir da raiz do repositório:

```powershell
# PowerShell (mantém as barras "/" exigidas pelo sideload)
$stage = "$env:TEMP\nox-roku-stage"
Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
robocopy roku $stage /E /XD .* | Out-Null
# README e script de empacotamento não entram no pacote do canal
Remove-Item "$stage\README.md" -Force -ErrorAction SilentlyContinue
Remove-Item "$stage\package.ps1" -Force -ErrorAction SilentlyContinue

Remove-Item "roku/nox-player-roku.zip" -Force -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stage, "$PWD\roku/nox-player-roku.zip")
```

`zipinfo -1 roku/nox-player-roku.zip` deve listar `manifest` na primeira linha,
depois `source/main.brs` e `components/*.xml` — com barras normais. Se as
entradas aparecerem com `\`, o instalador da TV não encontra os arquivos:
nesse caso gere o zip como acima (ou por `tar -a -cf roku/nox-player-roku.zip
-C roku .` no Windows 11).