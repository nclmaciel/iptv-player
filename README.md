# Nox Player (web, local)

Player de IPTV no navegador que consome uma playlist **M3U/M3U_plus por URL**
(ou arquivo servido localmente), com busca, favoritos, categorias, EPG (XMLTV)
e playback de três formatos — tudo sem build step e sem dependências npm.

```
npm start            # abre em http://127.0.0.1:4300
npm run dev          # idem, com --watch          # idem, com --watch
npm test             # testes (node:test, sem dependencias)
```

## Playlist e EPG padrão (config.json)

O arquivo opcional **`config.json`** na raiz do projeto define a playlist e o EPG
padrões do servidor:

```json
{
  "playlistUrl": "http://servidor.com/get.php?username=...&password=...&type=m3u_plus",
  "epgUrl": "http://servidor.com/xmltv.php?username=...&password=...",
  "parentalPin": "0000"
}
```

`parentalPin` é o **PIN do controle dos pais** (4 dígitos, padrão `0000`): é ele
que abre as categorias adultas. O valor é gravado pelo próprio app (card
**Controle dos pais** em Configurações) — o arquivo não é versionado porque
guarda as credenciais do provedor.

Com ele, **qualquer navegador que abrir o app já entra com o provedor
carregado** (não é preciso colar a URL de novo em cada máquina/navegador). Sem
o arquivo, o app funciona como antes: a URL é colada em **Configurações** e fica
salva no `localStorage` daquele navegador.

O arquivo **não é versionado** (está no `.gitignore`) porque guarda as
credenciais do provedor. Para trocar de provedor, edite o `config.json` e
reinicie o servidor — a URL guardada no navegador tem prioridade sobre o
padrão, então limpe o `localStorage` (`iptv:playlistUrl`) ou carregue a nova
URL à mão em **Configurações**.

## Como usar

1. Abra `http://127.0.0.1:4300` — a **tela inicial** abre primeiro, com a
   **barra do topo do app** no lugar (ela é o cabeçalho de todas as telas, no
   **estilo Netflix**: a **lupa** à esquerda, a **navegação em texto**
   — **Início**, **Canais**, **Filmes**, **Séries** — **centralizada**, com o
   item ativo em **pílula branca** (texto escuro) e a marca no canto direito).
   Abaixo dela vem a **marca no
   topo** (a lua crescente grande, centrada **atrás** do nome "NOXPlayer" em
   branco suave) e 5 **cartões no degradê da marca**
   (`--nox-gradient`: de `#7C3AED` a `#6429C4`, a 135°, o mesmo gradiente
   oficial dos botões e dos estados selecionados) — Canais, Filmes, Séries,
   Playlists e Configurações — cada um com
   um **ícone de traço** (sinal, rolo de filme, pilha de temporadas, sliders e
   lista com play), sem círculo nem fundo (o tipo do conteúdo fica no `title`
   do botão). Os **cartões ficam centralizados entre a marca e a validade**
   (rodapé), com o mesmo respiro em cima e em baixo. **Nenhum controle do
   launcher tem contorno nem preenchimento**: os cinco cartões são o
   degradê da marca — o que os separa é a cor e a sombra
   difusa, não uma borda. O **ícone e o nome ficam centralizados** no cartão (o bloco
   ícone+nome no meio, com o espaço sobrando em cima e em baixo), e o cartão é
   **esticado na vertical** (mais alto que largo). Setas
   ←/→ navegam entre os
   botões e `Enter` ativa (estilo controle de TV); o foco é marcado por um
   **anel violeta** (visível também sem movimento, se o sistema pedir
   `prefers-reduced-motion`). No **rodapé, centralizado**, fica a **validade da
   playlist**: o app pergunta ao provedor (`user_info` do Xtream) e mostra a data
   de expiração — quando o provedor não informa expiração, avisa isso no lugar
   ("Sem data de expiração.").
   - A navegação por teclado passa por **todos** os controles da tela, na
     ordem em que aparecem: `←`/`→` vai de um para o outro (a barra do topo —
     lupa, Início e abas — e os cinco cartões, com volta ao início no fim),
     `↑`/`↓` pula de uma fileira
     de cartões para a outra quando eles quebram em telas estreitas, e
     `Home`/`End` vão para o primeiro/último cartão. `Espaço` e `Enter` ativam
     o controle focado; voltar de outra tela (**Início**, `Esc`) **devolve o
     foco ao launcher**, para o teclado não ficar sem alvo. `Esc` na própria
     tela inicial não faz nada.
   - `Espaço`, `F` e `M` são atalhos do player e **não valem na tela inicial**
     (não há vídeo em cena): o `Espaço` ativa o cartão focado. A `/` pede a
     busca (abre a barra de busca, ou a página de busca de filmes e séries
     quando a tela inicial está em cena) — ela mostra **uma linha de 10
     filmes e uma linha de 10 séries** (a mesma grade de 10 colunas, sem
     quebra).
   - A tela inicial também é o painel de **estado**: enquanto a playlist baixa
     (~76 MB) aparece a pílula "Carregando playlist…" com spinner (o estado é
     anunciado por leitores de tela); se falhar, o aviso em vermelho diz para
     abrir Configurações; sem playlist nenhuma, o aviso aponta a ação ("Abra
     Configurações para adicionar a sua").
2. **Canais/Filmes/Séries**: entram na biblioteca correspondente (carregando no ato
   a playlist salva, se houver). **Configurações**: abre o filtro parental.
   **Playlists**: gerencia os provedores já salvos. O botão **Início** (topo)
   volta ao launcher (na tela inicial ele já está no lugar e não faz nada).
3. A playlist M3U (`get.php?...&type=m3u_plus`) vem da `playlistUrl` do
   `config.json` do servidor ou da última URL salva neste navegador; para trocar
   de provedor, use **Adicionar playlist** na página de **Playlists** (ou
   ajuste o `config.json` do servidor e reinicie o servidor).
4. Use as abas de biblioteca na barra do topo (**Canais / Filmes / Séries**) — a
   mesma barra é o cabeçalho do app: ela aparece na tela inicial, na biblioteca
   e na página de busca. Na tela inicial, a aba escolhida leva para a
   biblioteca correspondente. Cada aba
   tem categorias próprias e **busca na aba inteira**: ao digitar no campo do
   topo, o app procura **todos** os canais, **todos** os filmes ou **todas** as
   séries da aba — a categoria escolhida (e os filtros de Favoritos/Continue
   Assistindo) **não recortam** o resultado. Enquanto a busca está ativa o campo
   avisa o alcance ("Buscar em todos os canais"). Fora da biblioteca, o mesmo
   campo abre a **página de busca de filmes e séries** (é lá que mora o
   resultado).
   - A **navegação da barra** é só texto: os itens ficam com fundo
     arredondado ao passar o mouse e o item da seção em cena mantém a
     **pílula branca** (texto escuro). A pílula é um elemento solto sobre a
     navegação: quando a seção muda, ela **rola de um item para o outro**
     (0,3 s), em vez de saltar de um lugar para outro.
   - A **busca fica recolhida** atrás da lupa: o que aparece na barra, em
     repouso, é só o ícone. Clicar na lupa (ou apertar `/`) **abre a barra de
     busca com uma animação**: a barra cresce a partir da lupa, que fica
     exatamente onde estava, enquanto a navegação dá lugar para ela. Na
     página de busca, a lupa vira a **seta de voltar**. O campo é só o
     **contorno** (sem preenchimento), e no foco a borda acende em violeta.
   - **Canais**: lista de linhas (logo, nome, categoria e badge "agora") na coluna
     ao lado do player, com rolagem infinita. Ao **entrar na aba, ela abre na
     primeira categoria do provedor e o primeiro canal dessa categoria já começa
     a tocar** — a lista nunca fica vazia esperando uma escolha. Clicar de novo na
     aba **Canais** volta para a primeira categoria (sem reiniciar a stream que já
     está tocando); sair para Filmes/Séries (ou para a tela inicial) **encerra a
     transmissão**, devolvendo a conexão ao provedor. Enquanto nenhum item está
     selecionado, a coluna do player fica **vazia** (sem vídeo, sem aviso e sem o
     painel de Programação).
   - **Filmes / Séries**: o conteúdo vira um **catálogo de capas** em grade, ocupando
     a largura toda — o player e a lista de linhas saem da tela. A grade tem
     **no máximo 10 itens por linha**: o número de colunas é recalculado
     conforme a largura da área, mantendo a capa com pelo menos **180 px**
     (**8 colunas em 1920 px**, 5 em 1366 px; as 10 colunas só aparecem em
     telas muito largas, tipo 2560 px — com mouse e teclado a capa precisa
     ficar legível, e 10 colunas de ~150 px ficavam pequenas demais). A **capa preenche o cartão
     inteiro** (o cartaz entra em `object-fit: cover` sobre a proporção 2/3) e o
     **nome do item fica sobre a imagem**, no rodapé, sobre um degradê
     escuro — **sem contorno**: a capa é o cartão, de ponta a ponta (o foco
     de teclado continua visível por um anel violeta externo). O nome usa a
     largura toda do cartão e quebra em até **duas linhas**: ele não é
     cortado no meio ("Adolescente..." virava "Adolescente"); só nomes
     realmente longos (poucos) ganham reticências, e o nome inteiro segue
     na dica (tooltip) do cartão. O **percentual do progresso** ("42%") só
     reserva espaço à direita nos cartões que o mostram. As capas são pedidas
     no **tamanho `w300` do TMDB** (`w300_and_h450_bestv2`, ~30 kB em vez de
     ~120 kB do cartaz grande) e chegam com `decoding="async"`: a grade fica
     bem mais rápida. A rolagem infinita continua
     valendo. Clicar numa capa abre a **página de detalhes** (veja abaixo);
      de lá, **▶ Assista agora** abre o **playback em tela cheia** (tela cheia
      do navegador — só o vídeo; o site continua como está). Ao sair da tela
      cheia (Esc), o app volta para a **página de detalhes** do item (o botão
      **← Detalhes** no topo faz o mesmo); o catálogo continua a um clique de
      lá (botão **↩**). Sair do player encerra a reprodução e devolve a
      conexão ao provedor. Na tela do playback ficam **só o vídeo e o botão
      ← Detalhes**: os painéis de TV ao vivo (*agora tocando* e *Programação*)
      não aparecem em filmes e séries.
   - **Séries**: o catálogo mostra **um cartão por série**, não por episódio. A
     playlist entrega ~282 mil episódios de ~9.945 séries (com o mesmo show repetido
     em várias categorias), o que enchia a grade de cópias. As capas vêm da API do
     provedor (`get_series`), porque o logo da M3U repete o mesmo cartaz em séries
     diferentes. **As iniciais do título ficam atrás da capa** (como placeholder):
     enquanto o cartaz não chega, o cartão mostra o título em vez de um retângulo
     vazio — e a capa **não é descartada** se demorar (o app não desiste mais dela
     depois de 5 s, o que matava as imagens que ainda estavam na fila do
     carregamento preguiçoso). Os demais episódios ficam na página de detalhes
     (temporadas/episódios).
   - **Continue Assistindo**: nas abas Filmes e Séries, o app guarda no navegador
     (uma lista por playlist, em `localStorage`) o que você começou a assistir.
     Um item entra na lista depois de 30 s e sai quando chega perto do fim
     (ou quando termina). A lista é **por título**: uma série aparece em **um
     cartão só** — assistir outro episódio atualiza esse cartão (o episódio mais
     recente é o que ele retoma), em vez de duplicar a série na categoria. A lista que já estava salva (do formato antigo, um registro por episódio) é juntada na leitura, então quem já tinha a série repetida não precisa assistir nada de novo para consertar. Cada
     episódio começado guarda o seu próprio ponto, então a página de detalhes
     marca todos eles com a barra de progresso e o player retoma cada um de onde
     parou. O cartão mostra a **barra de progresso** e o
     percentual — a barra e o percentual são desenhados **sobre o cartão**, por cima do
     nome (que agora aparece sobre a capa), e o selo do episódio fica na capa;
     na página de detalhes o episódio parado fica marcado e o
     botão vira **▶ Continuar** — o player retoma a reprodução no ponto em que
     parou. É a categoria em que as abas **Filmes** e **Séries** abrem: você
     vê na hora o que parou de assistir (e o aviso "Nada para continuar…"
     enquanto a lista estiver vazia).
   No painel de categorias à esquerda há dois grupos fixos no topo — **Continue
   Assistindo** (só nas abas Filmes e Séries: os filmes e séries que você
   começou e não terminou, com a barra de progresso sobre o cartão e o episódio
   parado marcado; o player retoma de onde parou), **Favoritos** (só os
   itens marcados com ★; no catálogo a estrela aparece no canto da capa) e
   **Visto Recentemente** (só na aba Canais: os canais que você assistiu, do
   mais recente para o mais antigo) — seguidos pelas **categorias do
   provedor**, organizadas pela
   **API Xtream**: cada aba lista só as categorias do seu tipo (Canais vê as de
   `get_live_categories`, Filmes as de `get_vod_categories`, Séries as de
   `get_series_categories`), com a contagem real de itens. **Cada aba abre
   com um conteúdo**: Canais na **primeira categoria** (com o primeiro canal
   tocando), Filmes e Séries em **Continue Assistindo**; clique numa categoria
   para ver o conteúdo dela — clicar de novo nela (ou em **Favoritos** /
   **Visto Recentemente** / **Continue Assistindo**) desliga o filtro.
5. O EPG (XMLTV) **carrega sozinho** quando o servidor tem um `epgUrl` no
   `config.json` — não há campo para ele nas Configurações.
   O painel **Programação** (abaixo do player) mostra "agora"/"próximo" e a grade do
   canal selecionado; os badges "agora" na lista também são para TV ao vivo.
   Em Filmes/Séries o painel indica que o EPG não se aplica (só TV ao vivo tem grade).
   O painel ocupa **a altura que sobrou no palco** e a lista de programas rola
   por dentro dele — com o playback menor (e o palco sem barra horizontal), a
   Programação deixou de ficar espremida num cantinho. O cabeçalho do painel
   mostra **só o título** (sem a contagem de "N programas · N canais").
6. Clique em um item para assistir. Botões e atalhos:

| Ação | Atalho |
|---|---|
| Pausar / retomar | `Espaço` (na biblioteca) |
| Silenciar | `M` |
| Tela cheia | `F` (alterna entrada/saída) |
| Navegar na tela inicial | `←` / `→` (e `↑` / `↓` entre fileiras de cartões) |
| Primeiro / último cartão | `Home` / `End` |
| Focar a busca | `/` |
| Trocar de canal (foco na lista) | `↑` / `↓` + `Enter` |
| Limpar a busca | `Esc` (com a busca focada) |
| Fechar a página de detalhes | `Esc` |
| Cancelar a edição de uma playlist | `Esc` (com a edição aberta) |

`Espaço` pausa/retoma em qualquer lugar (inclusive com uma linha da lista focada);
`Enter` é o que abre o item focado. Sair da biblioteca (voltar ao launcher ou abrir
Configurações) **encerra o playback** e devolve a conexão ao provedor.

## Página de detalhes (Filmes/Séries)

Clicar numa capa do catálogo abre a **página de detalhes** no lugar da grade
(o painel de categorias continua à esquerda; `Esc` ou o botão **↩** devolvem o
catálogo). Escolher uma categoria no painel — uma do provedor, **Favoritos** ou
**Continue Assistindo** — também fecha a página de detalhes: o catálogo volta
a ser a tela principal. A página se preenche com os metadados que o provedor
expõe na própria API Xtream (`player_api.php`) — a playlist M3U não traz
sinopse/elenco/nota, então o servidor busca sob demanda e faz cache por alguns
minutos:

- **Herói no estilo Netflix**: o *backdrop* do título ocupa a largura toda e o
  texto fica **sobre** a imagem — tipo, **título**, **nota em estrelas** (a nota
  do provedor, 0-10, preenche até 5 estrelas pela metade), **duração** e
  **classificação** e o **elenco** em pílulas. O degradê escurece a esquerda e a
  base, para o texto ficar legível sobre qualquer imagem. A **página de
  detalhes é um painel com os cantos arredondados** (o raio vem do mesmo
  `--radius` do app, e o `overflow` corta o herói e o corpo nesses cantos) e o
  botão de voltar é um **botão redondo** (40 px de lado, raio 50%, sem
  contorno — só o glifo `↩` sobre o véu escuro; o anel de foco violeta
  continua marcando o foco de teclado);
- **▶ Assista agora** (toca o título escolhido; vira **▶ Continuar · T1E2**
  quando há progresso guardado), **Trailer** (abre o trailer do YouTube em nova
  aba — só aparece quando o provedor tem o link) e **★** para favoritar (a
  estrela vira o mesmo favorito do cartão do catálogo);
- **Corpo enxuto**: só a **sinopse** (texto completo, uma vez só) e a grade de
  episódios — sem ficha técnica, sem poster lateral e sem painel de JSON;
- **Séries**: as temporadas viram **pílulas** ("Temporada 1") e os episódios
  formam uma **grade vertical** — cada episódio ocupa a **largura toda**, com a
  **capa 16/9 à esquerda** e, à direita, o **número** (`T1 · E2`), o **título**,
  a **sinopse** e as etiquetas do que a API diz dele (**duração**, **data de
  estreia** e **nota** — o formato do arquivo e o bitrate não são etiquetas).
  Clicar num episódio toca
  aquela gravação; o que tem progresso guardado fica marcado, com a barra sobre
  a capa e o percentual. A página **abre na primeira temporada** ("Temporada 1")
  e **nenhum episódio vem pré-selecionado**: a grade começa neutra, e só o que
  o usuário escolher toca.

O que o provedor **não** tem não é inventado: quando o episódio não vem com
capa própria (`info.movie_image`), a capa da série ocupa o lugar; quando não
vem sinopse, a linha avisa que o provedor não trae uma. A capa do episódio é
pedida no tamanho pequeno do TMDB (`w300_and_h450_bestv2`), e a nota `0` do
provedor é lida como "sem nota".

### Extrair tudo da API

O servidor normaliza **tudo o que a `player_api.php` devolve**: nenhum campo do
provedor é descartado no caminho. A tela mostra só o que faz sentido para o
usuário (herói, sinopse e episódios) — o resto segue sendo extraído e está no
payload da API, caso o cliente queira usar.

| Origem na API | O que o player extrai |
|---|---|
| `get_series_info` → `info` | nome, título original, ano, capa, sinopse, elenco, direção, gênero, `release_date`/`releaseDate`, `last_modified`, `rating`, `rating_5based`, `backdrop_path`, `youtube_trailer`, `episode_run_time`, `category_id`, `category_ids` |
| `get_series_info` → `seasons` | uma ficha por temporada: **nome**, **capa**, **data de estreia**, **total de episódios**, **nota** e **resumo** (vão para a pílula da temporada e para a linha de ficha abaixo dela) |
| `get_series_info` → `episodes` | por episódio: **capa**, **sinopse**, **duração** (`HH:MM:SS` e em segundos), **data de estreia**, **nota**, **bitrate**, **formato**, **TMDB**, **tempo de exibição**, **faixas de legenda**, **`direct_source`**, **`custom_sid`** e **data de adição** |
| `get_vod_info` → `info` | nome, `o_name`, sinopse (`plot`/`description`), elenco (`cast`/`actors`), direção, país, classificação (`age`/`mpaa_rating`), gênero, capa, backdrops, trailer, `release_date`/`releasedate`, duração, `duration_secs`, `bitrate`, `rating`/`rating_5based`, `tmdb_id`, `kinopoisk_url`, `rating_count_kinopoisk`, `episode_run_time`, legendas |
| `get_vod_info` → `movie_data` | `stream_id`, nome, título, ano, `added`, `category_id`/`category_ids`, `container_extension`, `custom_sid`, `direct_source` |

Duas coisas que antes eram ignoradas e agora valem mais que o caminho padrão
do player:

- **`direct_source`** — quando o provedor manda o link direto da gravação, é
  ele que o player usa (não o `series/<user>/<pass>/<id>`);
- **`custom_sid`** — quando existe, é o id que entra na URL do episódio.

O que o provedor **não** devolve continua vazio: em "Os Vizinhos Green", por
exemplo, o `get_series_info` volta com `movie_image: null` e `plot: null` em
todos os episódios (o `get_vod_info` do mesmo episódio também volta vazio) —
nesse caso a capa da série ocupa o lugar da capa do episódio e a linha avisa
que não há sinopse. É falta de dado na fonte, não do player.

Como o nome da M3U é por episódio (ex.: "Serie X S01E04") e o da API é o da série
inteira, o servidor casa os nomes (mesma categoria + nome igual sem o sufixo
`SxxExx`) para achar as temporadas. Título/dados inconsistentes no provedor
(ano errado, texto com tampas quebradas) são exibidos como vieram: é o conteúdo
da fonte, não do player.

## Página de Configurações

Accessible pelo botão **Configurações** do launcher (tela inicial), ou pelo botão
**Início** na barra do topo da biblioteca. A página tem dois cards:

| Card | O que faz |
|---|---|
| **Conteúdo** | Interruptor **Bloquear conteúdo adulto** (filtro parental): esconde canais, filmes e séries de categorias adultas (`XXX`, `Adult`, `Erótico`…) |
| **Controle dos pais** | Troca do **PIN** que abre as categorias adultas (atual, novo e confirmação) |

A URL da playlist não fica mais na tela: o app carrega a última URL salva neste
navegador ou, na primeira abertura, a `playlistUrl` do `config.json`. Trocar ou
gerenciar provedores é na página de **Playlists** (entradas já salvas) ou
ajustando o `config.json` do servidor.

**Filtro parental.** A preferência fica no navegador
(`localStorage: iptv:adultBlock`, padrão desligado) e vale por navegador, não
por conta: em outro computador o filtro começa desligado. Categorias com rótulo
adulto do provedor (`XXX`, `Adult`, `Erotico`, `Sexy`, `Playboy`…) somem
inteiras; títulos só são bloqueados quando carregam uma marca explícita
(`pornô`, `hentai`, `brazzers`, `onlyfans`) — palavras ambíguas como
*playboy*, *milf* e *xxx* ficam de fora, para não derrubar obras normais como
*Um Playboy em Apuros*, *American Playboy*, *Mansão das MILFs*, *xXx: Reativado*
ou o canal *Essex*. Com o filtro ligado, o servidor devolve as
listas, as contagens e os detalhes de VOD já sem o conteúdo adulto (`safe=1`),
inclusive atalhos por id (favoritos, último canal).

**Controle dos pais (PIN).** Toda categoria com conteúdo adulto fica
**trancada**: ela continua visível na navegação (com um cadeado ao lado do
nome), mas clicking nela abre um diálogo que pede o **PIN**. O PIN padrão é
**`0000`** e pode ser trocado no card **Controle dos pais** das Configurações
(PIN atual + novo + confirmação). Detalhes:

- O PIN fica **no servidor** (`config.json` → `parentalPin`), não no navegador:
  trocar o PIN vale para todos os navegadores da máquina. O navegador **não
  guarda** o PIN — ele só o mantém **na memória da aba** enquanto a sessão
  está aberta (recarregar a página tranca tudo de novo).
- O PIN viaja no header **`X-Parental-Pin`** (fora da URL, para não sobrar no
  histórico nem no log do servidor). Sem ele — ou com ele errado — o servidor
  responde **403** com `{ "requiresPin": true }` para a categoria adulta e o
  app abre o diálogo do PIN; depois de conferido, o pedido é repetido.
- Enquanto o PIN não é informado, os **itens adultos ficam fora** das
  listagens gerais (busca, "todos", favoritos, "visto recentemente"): só a
  categoria trancada os devolve, depois do PIN.
- O filtro **Bloquear conteúdo adulto** é absoluto: ligado, ele esconde a
  categoria e o servidor recusa o acesso **mesmo com o PIN correto**.
- O PIN nunca sai do servidor pela API: `/api/parental` devolve só o estado
  (`required`, `padrao`) — se o PIN ainda é o padrão `0000` ou já foi
  personalizado.

Tudo o mais saiu da tela: o EPG (XMLTV) carrega sozinho a partir do
`config.json` do servidor, e volume, favoritos, histórico e atalhos ficam
resolvidos no player e no `localStorage`.

`Esc` (ou o botão **Início** na barra do topo) volta para a tela de onde a
página foi aberta.

## Página de Playlists

Accessible pelo cartão **Playlists** do launcher (tela inicial). A página cuida
de **vários provedores M3U** no mesmo navegador:

| Card | O que faz |
|---|---|
| **Salvas** | A lista: a playlist **padrão do servidor** (fixa, vem do `config.json`) e as playlists salvas neste navegador |

O botão **Adicionar playlist** (no topo da página) abre um formulário curtinho
— nome (opcional) + URL — no topo do card: **Adicionar** salva a playlist na
lista e passa a usá-la; **Cancelar** (ou `Esc`) fecha o formulário sem mudar
nada.

- A navegação da barra do topo aparece em **todas** as telas (inclusive em
  Configurações e Playlists): escolher **Canais / Filmes / Séries** leva para a
  biblioteca com aquela aba ativa.
- Cada entrada mostra o **nome**, o **endereço sem a credencial** (host +
  caminho — o `username`/`password` da query string não vai para a tela) e o
  estado: **Em uso**, **Do servidor** ou os botões **Usar**, **editar** (ícone
  de lápis) e **remover** (ícone de lixeira).
- **Usar** troca a playlist: o servidor entrega a que ainda está no cache
  (TTL de 30 min) sem baixar os 76 MB de novo; o EPG acompanha a troca quando
  o XMLTV pode ser derivado da URL (`get.php` → `xmltv.php`, provider Xtream).
- **Editar** (lápis) transforma a própria linha em um formulário (nome + URL),
  com `Salvar` / `Cancelar`; `Esc` cancela a edição antes de fechar a página.
- **Remover** (lixeira) apaga a entrada da lista; se ela estava em uso, o app
  volta para a primeira que sobrou (ou para a padrão do servidor).
- A **entrada fixa do servidor** também tem lixeira: removê-la não mexe no
  `config.json`, só esconde a playlist padrão neste navegador e para de
  auto-carregá-la na próxima abertura (`iptv:serverPlaylistHidden`). Para
  trazer de volta, é só cadastrar a URL de novo pelo botão **+ Adicionar
  playlist**.
- A lista não tem limite. Ela vive no `localStorage` (`iptv:playlists`), junto
  com a playlist ativa (`iptv:playlistUrl`); favoritos e progresso de VOD já são
  escopados por playlist, então trocar de provedor não mistura as listas.
- A URL guardada no navegador tem prioridade sobre a padrão do servidor: para
  voltar ao padrão, remova a entrada salva (ou limpe `iptv:playlistUrl`).

`Esc` (ou o botão **Início** na barra do topo) volta para a tela de onde a
página foi aberta.

## Arquitetura

```
navegador ──> servidor Node local (http://127.0.0.1:4300)
                ├─ indexa a playlist no servidor (API paginada + busca server-side)
                ├─ organiza as categorias pela API Xtream do provedor
                ├─ indexa o EPG XMLTV (casamento de canal por nome normalizado)
                └─ /api/proxy  ──> provedor/CDN (CORS não é problema fora do browser)
```

- `server.js` — rotas da API (`/api/playlist`, `/api/channels`,
  `/api/channels/favorites`, `/api/channels/ids`, `/api/vod/info`,
  `/api/vod/covers`, `/api/account`,
  `/api/parental`, `/api/parental/check`, `/api/parental/pin`,
  `/api/epg*`, `/api/status`, `/api/health`, `/api/proxy`) e arquivos estáticos.
  As rotas de conteúdo aceitam `safe=1` (ou `{ "safe": true }` nos POSTs):
  com o filtro parental ligado, categorias, itens e contagens adultas são
  omitidos; `/api/vod/info` de um item bloqueado responde `403`.
  As rotas de conteúdo também aceitam o header **`X-Parental-Pin`**: com o PIN
  certo, as categorias adultas abrem; sem ele, respondem `403` com
  `requiresPin`. O PIN é conferido no servidor (`config.json` → `parentalPin`),
  vale para todos os navegadores e só existe na memória da aba do browser.
- `public/css/brand.css` — camada de identidade: tokens (cor, tipo, espaço,
  raio, elevação, movimento) e primitivas da marca (lockup, símbolo).
  `public/css/styles.css` consome esses tokens.
- `lib/categories.js` — taxonomia do provedor (Xtream): busca
  `get_live_categories`, `get_vod_categories` e `get_series_categories`, casa
  cada grupo da M3U com a categoria oficial do seu tipo e monta o índice das
  categorias. A chave carrega o tipo (`live:12`, `movie:44`, `series:7`), então
  "Ação" de canais e "Ação" de filmes não colidem. Sem API (provedor fora do ar,
  credenciais ausentes ou playlist que não é Xtream), cada grupo da playlist
  vira uma categoria da aba correspondente — a navegação continua igual.
- `lib/upstream.js` — cliente HTTP nativo (`node:http`/`node:https`) com
  redirects manuais. Não usa `fetch`/undici: cancelar um body no meio do
  stream derruba o Node 24 com `AssertionError` (`Parser.finish`).
  Também filtra destinos link-local/metadata (SSRF). O helper `fetchJson`
  (usado pela `player_api.php`) também passa por aqui — com o `res.json()`
  do undici, um timeout no meio da leitura deixava a promessa pendurada
  para sempre e o pedido do navegador nunca mais respondia.
- `lib/proxy.js` — repassa streams resolvendo CORS, segue redirects com token,
  repassa `Range` (seek em MP4 grande), reescreve URIs de manifestos HLS e faz
  **relay com reconexão** para MPEG-TS (muitos provedores entregam o stream em
  rajadas de 15–40 s e fecham a conexão). No relay MPEG-TS só saem pacotes
  completos de 188 bytes: a cauda incompleta de cada rajada é descartada, senão a
  rajada seguinte (que começa com um PAT novo) entraria deslocada na grade e o
  demuxer do navegador perderia o sync (`sync_byte != 0x47` no console).
- `lib/playlist.js` — parser M3U assíncrono (prefere o event loop), índice por
  grupo, busca normalizada sem acentos. Além do tipo técnico da mídia, classifica
  cada entrada por **tipo de conteúdo** — `live` (canal), `movie` (filme) e
  `series` (episódio) —, que alimenta as abas de biblioteca:
  - caminhos Xtream `/movie/...` → filme; `/series/...` → série;
  - sem marcação no caminho: arquivo de VOD (MP4/MKV…) vira filme, ou série se
    o nome casa com padrão de episódio (`S01E143`); streams `.ts`/`.m3u8`
    contidos no caminho comum são canais ao vivo.
- `lib/adult.js` — filtro parental: marca, uma única vez por carga, as
  categorias adultas (rótulo do provedor, ou o grupo da M3U sem API) e os itens
  com marca explícita no título. Produz os conjuntos que o servidor consulta
  por pedido (`adultIndexes` por posição, `adultIds` por id), além das
  contagens por categoria/grupo usadas para corrigir os totais quando o filtro
  está ligado — e o conjunto `adultCategoryKeys`, que marca no resumo quais
  categorias ficam trancadas atrás do PIN do controle dos pais.
- `lib/epg.js` — parser XMLTV streaming (sem DOM), janelas de programação.
- `lib/vod.js` — normaliza o que a API Xtream devolve para a página de
  detalhes: `get_vod_info` (filme) e `get_series_info` (série + temporadas).
  Cada episódio vira um registro com **capa** (`info.movie_image`, encolhida
  para `w300_and_h450_bestv2`), **sinopse** (`info.plot`), **duração**,
  **data de estreia** (`info.released`), **nota** (`info.rating`), **formato**,
  **bitrate** e **data de adição** — tudo que o provedor tiver; o que faltar
  fica vazio e a tela cuida. A série também ganha país, classificação,
  lançamento, último episódio visto e a lista de *backdrops* (o herói usa o
  primeiro).
- `public/js/player.js` — `StreamPlayer` com 3 motores:
  - `hls.js` → manifestos `.m3u8` (qualidade automática: o hls.js escolhe o melhor nível);
  - `mpegts.js` → MPEG-TS ao vivo (`video/mp2t` não toca nativo no Chromium),
    transmux via MSE;
  - `<video>` direto → MP4/WebM (VOD), com Range pelo proxy.
- `public/js/progress.js` — o registro do "Continue Assistindo" (funções
  puras, testadas em `tests/progress.test.js`): uma **entrada por título** —
  uma série é uma entrada só, que guarda a posição de cada episódio começado
  (até 12) e aponta para o mais recente. Assinar outro episódio atualiza a
  entrada em vez de duplicar o cartão da série; a identidade da série é o
  `seriesId` do provedor (a playlist repete o mesmo show em várias
  categorias, cada uma com o seu cartão). O `app.js` cuida do storage e da
  tela; este módulo só decide o que entra, o que sai e o que cada URL
  retoma.

### Índice em memória

O parser monta, além da lista de canais, quatro índices que evitam varrer as
316 mil entradas a cada requisição:

| Índice | Uso |
|---|---|
| `byId` | busca por id (restaurar o último canal) e consulta de favoritos — O(1) |
| `typeIndex` | abas Canais/Filmes/Séries sem filtro de categoria |
| `groupTypeIndex` | categoria + tipo: pagina direto, sem materializar o grupo inteiro |
| `groupIndex` | categoria sem tipo (mistura de canais, filmes e episódios) |

Depois da carga, a **organização por categorias** acrescenta mais dois:

| Índice | Uso |
|---|---|
| `categoryIndex` | categoria oficial (Xtream) → itens da categoria, já separados por tipo |
| `seriesByCategory` | categoria oficial → um índice por show (a aba "Séries" mostra o show, não o episódio) |

A paginação e a busca devolvem **índices**, não objetos: a aba "Séries" (282 mil
episódios) não aloca centenas de MB por página rolada. Os ids são o hash djb2
de 32 bits da URL; como esse hash colide (~12 pares em 316 mil URLs), o parser
desempata com um sufixo — dois canais nunca compartilham o mesmo id.

### Categorias pela API Xtream

A playlist M3U traz um `group-title` por entrada. No Xtream ele costuma repetir
o nome da categoria, mas não é garantido: o provedor mistura canais, filmes e
séries no mesmo grupo, renomeia o grupo (`Filmes | Netflix`) e repete o mesmo
show em várias categorias. Por isso a taxonomia vem da API do provedor:

| Origem | Endpoint | Uso |
|---|---|---|
| Canais | `get_live_categories` | categorias da aba **Canais** |
| Filmes | `get_vod_categories` | categorias da aba **Filmes** |
| Séries | `get_series_categories` | categorias da aba **Séries** |

As três listas são buscadas na carga da playlist (em paralelo, com repetição
em caso de falha e em cache), e cada grupo da M3U é casado com a categoria
oficial do seu tipo por nome normalizado — sem acento, sem caixa, aceitando o
 grupo decorado (`Series | Netflix` → `Netflix`). Vários grupos podem cair na
mesma categoria oficial (eles somam no mesmo contador) e a hierarquia do
provedor (`parent_id`) é preservada, com as filhas recuadas na lista.

Cada item da playlist fica ligado à sua categoria oficial: é ela que aparece
como rótulo na lista de canais e no painel do player. **Sem API** (provedor fora
do ar, credenciais ausentes ou playlist que não é Xtream) cada grupo da
playlist vira uma categoria da aba correspondente — a navegação continua
funcionando, só que com os grupos dela.

### Cache

- Playlist e EPG ficam em memória com TTL de 30 min e **no máximo 2 índices de
  cada tipo** (LRU). Trocar de provedor não deixa o índice antigo (centenas de
  MB) preso na RAM.
- Um download em andamento é reaproveitado: pedir a mesma playlist duas vezes
  seguidas baixa os 76 MB uma única vez.

### Robustez com o provedor

O provedor recusa conexões em rajada: um 502 ou um timeout no meio do download
dos 76 MB da playlist (ou dos 15 MB do EPG) acontecia com frequência suficiente
para atrapalhar. O player se defende em três camadas:

| Camada | Comportamento |
|---|---|
| **Servidor** (`fetchTextWithRetry`) | Repete o download **3 vezes**, com espera crescente (1 s, 2 s). A mensagem da tentativa aparece em `/api/status` e no rodapé da biblioteca. |
| **Servidor** (`comTentativa`) | As consultas à `player_api.php` (detalhes de filme/série, validade da conta) repetem 1× quando falham. |
| **Browser** (`repetirCargaPadrao`) | Se a carga automática da playlist/EPG falhar ao abrir o app, ela repete por mais duas rodadas (4 s e 8 s depois), sem travar a abertura. |

Falhas **definitivas não são repetidas**: 4xx (senha errada, URL inexistente,
conta bloqueada) exige ação do usuário — insistir só gasta tempo e conexões.
Só 5xx, timeout e conexão derrubada no meio do download são tratados como
passageiros.

A URL da playlist/EPG só é gravada no `localStorage` **depois** de a carga dar
certo. Antes, uma falha do provedor no primeiro uso desativava o
auto-carregamento para sempre: a URL ficava salva, o app entendia que já
tinha carregado e exigia um clique manual em "Carregar" a cada nova abertura.

A carga da playlist e a do EPG são independentes: um EPG que falhou não
impede a carga automática do EPG na abertura seguinte. A URL guardada no
navegador tem prioridade sobre o padrão do servidor — para voltar ao padrão,
limpe a chave correspondente do `localStorage` (`iptv:playlistUrl` /
`iptv:epgUrl`).

### Segurança

- O proxy rejeita destinos **link-local e de metadados** (`169.254.0.0/16`,
  `fe80::/10`, `100.100.100.200`, `fd00:ec2::254`), verificados no IP real da
  conexão — um hostname que resolve para o endereço de metadados da nuvem
  também é barrado. Loopback é liberado (a playlist de demonstração é servida
  pelo próprio servidor). Para buscar stream de uma rede interna, use
  `ALLOW_PRIVATE_TARGETS=1`.
- CORS liberado em toda a API: o servidor é local, mas isso não protege a
  máquina de um site malicioso aberto no mesmo navegador. Trate a porta 4300
  como local e confiável.

### Tema (cores)

A paleta oficial do Nox Player tem **cinco cores** e nada fora delas entra na
interface (fora os estados semânticos de sucesso, erro e alerta). Tudo vive
nos tokens de **`public/css/brand.css`**, carregado antes do CSS do app.

| Cor | HEX | Aplicação |
|---|---|---|
| Preto profundo | `#09090D` | fundo principal (todas as páginas) |
| Grafite | `#1B1B27` | cards, menus, barras laterais e painéis |
| Violeta | `#7C3AED` | botões, seleções e ações — **cor de destaque única** |
| Violeta fechado | `#6429C4` | fim do gradiente oficial e bordas profundas |
| Branco suave | `#F5F3FA` | textos e ícones |

O **gradiente oficial** é `linear-gradient(135deg, #7C3AED 0%, #6429C4 100%)`
(`--nox-gradient`) e aparece só onde pedem destaque: botões principais,
estados selecionados, indicadores de navegação e iluminação sutil — nunca em
tudo. Não há segundo matiz de destaque: o roxo vibrante foi removido da
paleta e o violeta ocupa o seu lugar.

#### Fundos (superfícies)

| Token | Hex | Uso |
|---|---|---|
| `--nox-bg` | `#09090d` | fundo de todas as páginas (lançador, biblioteca, detalhes, busca, configurações, player) |
| `--nox-surface-1` | `#1b1b27` | **grafite**: cards, menus, barras laterais e painéis |
| `--nox-surface-2` | `#232331` | superfície elevada (cabeçalhos de painel, botões) |
| `--nox-surface-3` | `#2c2c3b` | superfície mais alta (hover, campos, toast) |
| `--nox-surface-4` | `#353547` | topo da escada (polegar da scrollbar) |
| `--nox-surface-glass` | `rgba(124,58,237,.08)` | véu violeta sobre superfícies |

#### Texto

| Token | Hex | Contraste no fundo | Uso |
|---|---|---|---|
| `--nox-text` | `#f5f3fa` | **18,1:1** | títulos e texto principal |
| `--nox-text-2` | `#c6c3d1` | **11,8:1** | texto secundário, sinopse, etiquetas |
| `--nox-muted` | `#9894a6` | **7,1:1** | legendas, rótulos, metadados |
| `--nox-faint` | `#6b6878` | 3,8:1 | texto decorativo (não usar para informação) |

#### Rampa violeta

| Token | Hex | Uso |
|---|---|---|
| `--nox-violet-100` | `#efe9fd` | branco com fio de violeta, highlights internos |
| `--nox-violet-200` | `#dcc9fc` | tom claro da rampa (reserva de contraste) |
| `--nox-violet-300` | `#a78bfa` | anel de foco — 7,3:1 |
| `--nox-violet-400` | `#8b5cf6` | hover do botão primário |
| `--nox-violet-500` | `#7c3aed` | **violeta**: preenchimento, barra de progresso, "no ar" |
| `--nox-violet-600` | `#6429c4` | **violeta fechado**: base do gradiente oficial |
| `--nox-violet-700` | `#4c1d95` | violeta profundo (bordas fundas) |
| `--nox-violet-glow` | `rgba(124,58,237,.34)` | halo da marca, brilho |

#### Destaque da interface

| Token | Valor | Uso |
|---|---|---|
| `--nox-accent` | `--nox-violet-500` (`#7c3aed`) | preenchimento: botão primário, barra de progresso, "no ar" |
| `--nox-on-accent` | `#f5f3fa` | texto sobre o accent — ~5,7:1 no meio do gradiente |
| `--nox-accent-text` | `--nox-text` (`#f5f3fa`) | **texto de destaque em branco** (aba, canal ativo) — 18:1 |
| `--nox-accent-soft` | `rgba(124,58,237,.16)` | fundo de seleção suave |
| `--nox-accent-soft-2` | `rgba(124,58,237,.32)` | hover do fundo de seleção |
| `--nox-accent-line` | `rgba(124,58,237,.55)` | **contorno do selecionado** — o único contorno violeta |
| `--nox-accent-glow` | `rgba(124,58,237,.35)` | halo de destaque |
| `--nox-focus-ring` | `--nox-violet-300` | anel de foco (acessibilidade) — 7,3:1 |
| `--nox-gradient` | `linear-gradient(135deg,#7c3aed,#6429c4)` | gradiente oficial |

Três usos, porque eles não pedem a mesma cor: **preenchimento** usa o violeta
(o gradiente oficial, com branco suave no texto), **texto de destaque** é
branco — o violeta fica no fundo e no contorno, nunca nas letras — e o
**anel de foco** é violeta-300, para o foco ser visto sem competir com o
texto.

#### Linhas e vidro

| Token | Valor | Uso |
|---|---|---|
| `--nox-line-1` | `rgba(245,243,250,.07)` | fio neutro padrão (cards, painéis, campos) |
| `--nox-line-2` | `rgba(245,243,250,.12)` | fio neutro de superfície elevada |
| `--nox-line-3` | `rgba(245,243,250,.20)` | fio neutro de hover |
| `--nox-glass-1..4` | `rgba(124,58,237,.05 → .28)` | véu violeta (busca, chips, botões) |

As bordas dos cards e dos campos de formulário, as barras de pesquisa e os
menus laterais usam essa família violeta translúcida: o contorno aparece sem
virar um filete branco.

#### Cores semânticas (não são marca)

| Token | Hex | Uso |
|---|---|---|
| `--nox-ok` | `#34d399` | sucesso — 10,3:1 |
| `--nox-warn` | `#fbbf24` | alerta, favorito — 11,9:1 |
| `--nox-err` | `#f87171` | erro — 7,2:1 |
| `--nox-err-text` | `#fecaca` | texto de erro (fundo do aviso) — 13,7:1 |
| `--nox-rating` | `--nox-warn` | nota por estrelas e marca de favoritado |

#### Gradientes e brilhos

| Onde | De → Para |
|---|---|
| Lua da marca (`public/img/moon.svg`) | `#A452F4` → `#7D3EF2` → `#5C2CEE` → `#4A18EE` (eixo ~151°, medido na arte) |
| Símbolo do app (`logo.svg` / `favicon.svg`) | `#A452F4` → `#7D3EF2` → `#5C2CEE` → `#4A18EE` (a mesma lua da marca) |
| Halo do lançador | `--nox-halo` (`rgba(124,58,237,.14)`) radial no topo → transparente |
| Degradê do herói | `rgba(9,9,13,.92 → .12 → .5)` horizontal + vertical até `--nox-bg` |

#### Barra de rolagem

As listas (canais, grupos, EPG, catálogo) usam a **scrollbar padrão**, via
`scrollbar-width: thin` e `scrollbar-color: var(--nox-surface-4) transparent`:
trilho transparente e polegar grafite, com 10px de goteira.

**Não usar `::-webkit-scrollbar*` aqui.** Qualquer regra desse tipo — mesmo
só no polegar — faz o Chromium voltar ao desenho clássico da barra, que traz
os **botões com as setinhas** no topo e na base. A scrollbar moderna,
controlada por `scrollbar-width`/`scrollbar-color` (Chromium 121+ e Firefox),
não tem setas. Em navegadores mais antigos a barra volta ao padrão do
sistema (sem setas no Windows 11, com setas no Windows 10).

**Regra da marca:** o fundo é preto profundo em todas as páginas; cards, menus,
barras laterais e painéis são grafite; o violeta marca botão e interativo
ativo; o violeta aparece nos gradientes e efeitos; o branco suave carrega
textos e ícones. Verde/âmbar/vermelho são **semânticos**, nunca decorativos.

**Contorno violeta só no selecionado.** Itens fora de seleção (cards,
logos de canal, campos, botões, divisores) usam fio **neutro** de branco
suave (`--nox-line-1/2/3`); o traço violeta (`--nox-accent-line`) aparece só
em aba ativa, canal ativo, grupo ativo e demais estados selecionados. O
**texto de destaque é branco** (`--nox-accent-text`) — o violeta fica no
fundo e no contorno, nunca nas letras.

A **marca visível no app** é o lockup **lua crescente + "NOXPlayer"**. A arte
oficial foi reconstruída a partir do PNG da marca: a lua é o disco maior menos
um disco deslocado para o alto-direita, com as pontas em (533,7; 225,6) e
(862,7; 614,4) — um crescente grosso, aberto para a direita. O gradiente foi
amostrado da arte e vai do violeta claro no alto-esquerda (`#A452F4`) ao violeta
profundo embaixo-direita (`#4A18EE`), passando por `#7D3EF2` e `#5C2CEE`. O
nome **inteiro é branco suave** — o "Player" perdeu o gradiente antigo, porque
na arte ele também é branco.

**Composição:** na tela inicial a lua fica **centrada atrás do nome** (o nome
passa por cima dela), como na arte; na barra do topo ela fica **no lugar do
"O"** de "NOXPlayer" — o lockup compacto é "N" + lua + "XPlayer". Em ambos os
casos a lua é centrada na **faixa das maiúsculas** (cap height), não na caixa
de linha: como a caixa de linha reserva mais espaço para o descendente do que
as maiúsculas ocupam, o centro da faixa fica **0,06em** abaixo do centro da
linha — e a lua desce esse tanto (`translateY(0.06em)`). O nome fica
opticamente no meio da lua, com o descendente do "y" pendurado abaixo, como
na arte.

**Proporção:** na tela inicial `.home-brand` define o `font-size` (42px no
layout alto) e a lua mede **3,47em** de altura — **5,03×** o cap height das
letras (0,69em), a mesma razão da arte (lua de 622px para um texto de 126px de
cap height). O wordmark usa peso **800** e `letter-spacing: -0.015em`, o mais
próximo da fonte geométrica da arte. Na barra do topo a lua ocupa o lugar do
"O": mede **0,71em** (o cap height mais 2,5%, a proporção da arte nova) e fica
entre o "N" e o "XPlayer", com `margin: 0 0.02em`. Tudo em `em`, então o
lockup escala sozinho (42px no lançador, 18px na barra). O nome usa o branco
suave `#F5F3FA` — o mesmo da arte nova.

O **símbolo do app** (`public/img/logo.svg`) é a **mesma lua crescente** do
lockup, no mesmo gradiente — sem o triângulo de play antigo. O favicon
(`public/img/favicon.svg`) é o símbolo sobre a caixa preta profunda (`#09090D`)
com cantos arredondados, para continuar legível em aba clara.

## Testes

```
npm test
```

Suíte com `node:test` (sem dependências): parser de playlist (incluindo
colisão de hash e paginação), parser de EPG, reescrita de manifestos HLS,
filtro de SSRF, organização de categorias (casamento grupo → categoria oficial,
separação por tipo, hierarquia e o caminho sem API), detecção de conteúdo
adulto (categoria × título, sem falso positivo em "Essex"/"Sex Education"),
**controle dos pais** (categoria adulta trancada no resumo, `403` com
`requiresPin` sem PIN, PIN errado, categoria abrindo com o PIN certo, filtro
adulto bloqueando mesmo com PIN, conferência do PIN e troca gravando no
`config.json`) e testes de integração da API — inclusive a regressão da porta
ocupada (a segunda instância precisa sair com código 1, não ficar viva sem
escutar) e as da
robustez com o provedor (download repetido após 502, erro 4xx não repetido,
`fetchJson` rejeitando em vez de travar quando o provedor corta a conexão no
meio do corpo) e o registro do **"Continue Assistindo"** (`tests/progress.test.js`):
série com **uma entrada só** quando o usuário assiste outro episódio (a
regressão do cartão duplicado), identidade pelo `seriesId`, ponto de cada
episódio preservado, migração do formato antigo e o limite de episódios por
série.

## Escala testada

- Playlist real: ~317 mil itens (76 MB) — download+índice+organização em ~15 s,
  busca em ~100 ms. Separação por conteúdo: ~2.262 canais ao vivo, ~32,3 mil
  filmes e ~282 mil episódios de séries (~9,9 mil séries).
- Categorias pela API Xtream: 41 de canais, 31 de filmes e 27 de séries,
  organizadas em ~0,6 s (índice de 317 mil itens).
- EPG XMLTV real: ~43 mil programas, ~1 mil canais (15 MB) em ~3 s.
- VOD: MP4 de 2 GB com seek por `Range` (206 Partial Content).
- Ao vivo: MPEG-TS 1080p contínuo por 80 s (2.305 quadros, 0 descartados) sem
  erro de console, com reconexão de rajada do provedor sem perder o sync.

## Limitações conhecidas (comportamento do provedor, não do player)

- **Conexões simultâneas**: o provedor de teste limita conexões por conta; abrir
  vários canais/abas ao mesmo tempo pode fazer a próxima conexão falhar. Por isso
  o player troca o `<video>` a cada item (estado limpo), espera 350 ms entre as
  trocas e **encerra o stream** quando você sai da biblioteca.
- **Fontes mortas**: alguns canais respondem 404/403 permanentes; o proxy não
  fica reconectando em 4xx/5xx e o player mostra o erro ("fonte respondeu com
  status de erro…") em vez de tentar outro canal.
- **Sessão lenta**: alguns canais demoram alguns segundos para começar a
  transmitir; o status "Conectando ao canal..." cobre esse período.
- **Credenciais na URL**: as credenciais ficam expostas na URL da playlist
  (característica do formato M3U do provedor; o player apenas as usa).

## Notas técnicas

- **A barra do topo é uma grade de três colunas** (`1fr auto 1fr`): a lupa +
  navegação fica na coluna do meio, **exatamente centralizada** na barra, e a
  marca fica no canto direito. Os itens da navegação são **só texto** (14,5 px,
  peso 600); o item da seção em cena vira a **pílula branca** (fundo `#fff`,
  texto `#0b0b12`) e os demais ganham só um véu branco no hover.
- **A pílula do item ativo rola**: ela é um elemento solto (`#nav-pilula`,
  `position: absolute`, `pointer-events: none`) sobre a navegação; o JS mede
  onde está o item ativo e desloca a pílula até lá (`transform` + `width`, com
  transição de 0,3 s). Por ser `transform`, o movimento é contínuo — a pílula
  não salta de um item para o outro. Na primeira vez ela nasce no lugar
  (transição desligada) e acompanha o redimensionamento da janela.
- **A cor do texto acompanha a pílula**: como a transição de `color` usa o
  atraso do estado **novo**, cada sentido tem o seu tempo — quem **sai** da
  seção clareia cedo (0,05 s + 0,12 s), quando a pílula já está saindo de
  cima dele, e quem **entra** escurece no fim (0,15 s + 0,15 s), quando a
  pílula chega. Sem esse cuidado o texto ficaria escuro (ou claro) fora do
  lugar, por cima da pílula branca.
- **A busca fica recolhida atrás da lupa**: o campo tem largura zero e o
  elemento `#search-field` recebe `inert` (some da navegação por teclado e do
  leitor de tela) enquanto está fechado. Ao abrir, o campo é **sobreposto** à
  navegação (`position: absolute` + `width` animados) — a lupa **não se move**,
  a navegação dá lugar (`visibility: hidden`, que preserva o espaço) e a barra
  cresce para a direita.
- **A tela inicial é uma grade**: os cinco cartões usam
  `repeat(5, minmax(180px, 200px))` — em telas estreitas (< 960 px) a grade
  vira `repeat(auto-fit, minmax(min(150px, 100%), 1fr))` (quantos cartões
  caibam na largura, e o `↑`/`↓` pula de uma fileira para a outra); em janelas
  baixas (≤ 760 px de altura) a marca e os cartões encolhem para caber sem
  rolagem. Se ainda assim não couber, o launcher rola por dentro
  (`overflow-y: auto`) em vez de cortar o conteúdo.
- **O launcher é uma grade de quatro faixas** (`auto auto 1fr auto`):
  cabeçalho, **marca**, **cartões** e rodapé. A marca fica **no topo** (logo
  abaixo do cabeçalho) e os cartões ficam **centralizados entre a marca e a
  validade do rodapé** — o mesmo respiro em cima e em baixo (a margem
  superior de 22 px dos cartões compensa a margem do rodapé). Em telas com
  altura fixa (≤ 960 px de largura) a página cresce com o conteúdo e o
  espaçamento vira explícito.
- **O cartão do launcher é esticado na vertical**: o ícone e o nome ficam
  centralizados no cartão (flex column com `justify-content: center`) e a
  altura mínima acompanha a tela — 250 px no layout alto, 210 px em TV
  (≤ 760 px de altura), 170 px em telas baixas e estreitas. A marca não usa
  mais `transform` para flutuar: quem a posiciona é a grade (a marca na
  segunda faixa, os cartões na terceira), então o logo nunca é cortado pelo
  topo em tela baixa.
- **O cartão do launcher usa o degradê da marca**: `--nox-gradient`
  (`linear-gradient(135deg, #7C3AED 0%, #6429C4 100%)`), o mesmo gradiente
  oficial dos botões e dos estados selecionados do app — sem vidro (com
  opaco, o `backdrop-filter` não teria efeito). O ícone e o nome ficam em
  branco suave `#F5F3FA` (5,2:1 sobre o violeta). No hover o cartão sobe 6 px
  e o degradê desloca um tom (`#8B5CF6 → #7C3AED`, como no `.btn.primary`),
  com o halo violeta mais forte. O anel de foco é `--nox-violet-200`
  (`#DCC9FC`), que mantém 3,7:1 contra o cartão (o `--nox-focus-ring` só
  daria 2,1:1 sobre o violeta).
- **Nenhum controle do launcher tem contorno nem preenchimento**: os cinco
  cartões são só cor sobre o fundo (o degradê da marca), sem borda. O que
  separa um cartão do outro é a cor e a sombra difusa.
- **A tela inicial não tem luz ambiente**: o fundo é o preto profundo
  (`--nox-bg`), sem gradiente, sem halo atrás da marca e sem brilho em volta
  dos cartões. Quem tem a luz ambiente é o **palco do player** (duas manchas
  violeta que derivam pelo fundo, ciclos de **18 s** e **24 s**, em `transform`
  apenas), como o "ambiente" do YouTube. As camadas ficam em `::before`/`::after`
  com `z-index: -1` dentro de um contexto de
  empilhamento próprio (`isolation: isolate`), e com `inset: 15%` para o
  `translate` + o `scale` da animação não as jogar para fora da área rolável
  (um pseudo-elemento transformado que passa da borda cria uma barra de
  rolagem fantasma). A deriva é **perceptível** (~18 px/s): com 3-4% de
  deslocamento em 26 s a luz praticamente não se mexia. Com
  `prefers-reduced-motion` as manchas param no lugar.
- **Testado em 16:9**: 1920×1080, 1600×900, 1366×768, 1280×720, 1024×576,
  960×540 e 854×480 — em todos os cinco cartões ficam numa fileira (ou em duas,
  no menor deles), a marca inteira aparece, o rodapé com a validade fica
  visível e a página não rola.
- **A tela inicial é um landmark `main`** (a biblioteca também é, mas fica
  escondida enquanto o launcher está visível): o leitor de tela sempre tem um
  único ponto de entrada. O estado da carga tem `role="status"`, e a
  auditoria de acessibilidade (Lighthouse) do launcher dá **100** — o resto do
  app ainda tem pendências de `role`/`list` na biblioteca.
- **A rolagem é interna**: a janela do navegador nunca cresce com o conteúdo.
  Lista de canais, catálogo de filmes/séries, categorias e página de
  Configurações rolam dentro dos seus próprios painéis (`#main-ui` é um flex
  column com altura limitada e a grade do `.layout` usa
  `grid-template-rows: minmax(0, 1fr)`). O scroll infinito depende disso: o
  evento de scroll precisa acontecer no container da lista (o `<ul>` dos canais
  ou a grade do catálogo), não na janela.
- **O painel "agora tocando" nunca encolhe**: ele é `flex: none` dentro do palco
  (`.stage`), que é um flex column. Sem isso, numa janela baixa (TV, emulador,
  o vídeo 16/9 ocupando quase tudo) o painel era espremido para poucos pixels e
  o `overflow: hidden` cortava o logo e o nome do canal ao meio. Agora ele
  mantém a altura natural e quem rola é o palco — como já acontecia com o
  vídeo e com o painel de Programação.
- **As colunas da biblioteca**: categorias (280 px), lista de canais (350 px) e
  palco — em telas estreitas (≤ 1180 px) as duas primeiras encolhem para 250 px
  e 300 px. As categorias ficaram mais largas porque os nomes longos
  ("Canais | Campeonatos Estaduais") eram cortados; o playback perdeu a mesma
  largura e, com ela, altura (o vídeo é 16/9), sobrando espaço para a
  Programação.
- **O playback ocupa a largura toda da coluna do player**: o vídeo é 16/9 e
  cresce junto com o palco (sem teto de largura), então não sobram faixas
  vazias nas laterais em telas grandes. A altura que sobra vai para o painel
  de Programação (que tem altura mínima de 140 px); se a janela for baixa
  demais para caber tudo, quem rola é o palco.
- **O palco não cria barra de rolagem fantasma**: `overflow-x: hidden` no
  `.stage` (o `overflow-y: auto` já transformava o eixo X em `auto`) e as
  camadas de luz ambiente com `inset: 10%` — um pseudo-elemento transformado
  que passa da borda entra na área rolável e fazia aparecer uma barra
  horizontal de 10 px, comendo altura do palco.
- A grade do catálogo (filmes/séries) tem **no máximo 10 itens por linha**: o
  `app.js` calcula quantas colunas cabem na largura disponível e publica isso
  em `--vod-cols`, que vira o `flex-basis` de cada capa. O piso é de **180 px**
  por cartão (`VOD_MIN_CARD`): em um monitor de 1920 px a grade fica com **8
  colunas** (~189 px por capa), em 1366 px com 5 — as 10 colunas só aparecem em
  telas muito largas (2560 px+). Sem esse valor (antes do cálculo), o próprio CSS mantém o
  teto de 10 por linha e o mesmo piso de 180 px. A grade continua em
  `flex-wrap` (e não `grid`): dentro da
  cadeia flex o track sizing da grade congela (linhas de ~10 px, cartões
  colapsados) e o `flex-basis` é o que dá ao poster a altura certa.
- A **página de busca** é a exceção: as duas grades (Filmes e Séries) têm
  sempre 10 colunas e no máximo 10 cartões cada — uma linha de filmes e uma de
  séries, sem quebra, em qualquer largura.
- Os pedidos do `mpegts.js`/`hls.js` não aparecem na aba do DevTools como
  recursos "completos" enquanto o stream estiver vivo — Resource Timing só
  registra recursos que terminam. Um stream ao vivo nunca termina.
- Favoritos, último canal e URLs carregadas ficam no `localStorage` do
  navegador. Os favoritos são **escopados por playlist** (chave
  `iptv:favorites:<hash da URL>`): trocar de provedor não mistura as listas.
  A lista antiga (sem escopo) é migrada automaticamente para a playlist salva.
- O progresso do VOD ("Continue Assistindo") também fica no `localStorage`,
  escopado por playlist (`iptv:progress:<hash da URL>`). A lista é **por
  título**: uma série é uma entrada só (o registro do módulo
  `public/js/progress.js`), que guarda a posição de cada episódio começado —
  a mesma série assistida em outra playlist não se mistura, e assistir outro
  episódio não duplica o cartão.
- O histórico de canais ("Visto Recentemente") segue a mesma regra: ids em
  `iptv:recent:<hash da URL>`, do mais recente para o mais antigo (máximo de
  40). Os dados do canal vêm do servidor por `POST /api/channels/ids`, então o
  storage guarda só os ids (como nos favoritos).
- Nada é persistido no servidor (cache da playlist/EPG só em memória, TTL de
  30 min).
- Somente local por design: bind em `127.0.0.1:4300`. Para rede interna, mexa em
  `HOST`/`PORT` no topo do `server.js` (aí o proxy passa a ser acessível por
  quem estiver na rede — avalie as implicações de credenciais).
