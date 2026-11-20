# Nox Player (web, local)

Player de IPTV no navegador que consome uma playlist **M3U/M3U_plus por URL**
(ou arquivo servido localmente), com busca, favoritos, categorias, EPG (XMLTV)
e playback de três formatos — tudo sem build step e sem dependências npm.

```
npm start            # abre em http://127.0.0.1:4300
npm run dev          # idem, com --watch          # idem, com --watch
npm test             # testes (node:test, sem dependencias)
```

## Sem playlist padrão: o usuário escolhe

O player **não tem playlist padrão** e **não fornece nenhuma**. Quem escolhe é o
usuário: ele cola a URL M3U de **qualquer servidor** na página de **Playlists**
(**Adicionar playlist**) e o app passa a usar aquela.

Consequências no servidor e no app:

- o servidor **não tem** `playlistUrl`/`epgUrl` de lugar nenhum: o `/api/health` não
  expõe `defaultPlaylist` nem `defaultEpg`, e nada é auto-carregado na abertura;
- a página de **Playlists** começa **vazia** (só o que o usuário adicionou) — não
  há entrada “Padrão do servidor”;
- a **URL escolhida** fica no `localStorage` do navegador (`iptv:playlistUrl`) e
  é recarregada automaticamente nas próximas aberturas;
- o **EPG** segue a playlist: quando o XMLTV pode ser derivado da URL (Xtream),
  ele troca junto.

O **`config.json`** continua existindo, mas só para as preferências do servidor:

```json
{
  "parentalPin": "0000"
}
```

`parentalPin` é o **PIN do controle dos pais** (4 dígitos, padrão `0000`): é ele
que abre as categorias adultas. O valor é gravado pelo próprio app (card
**Controle dos pais** em Configurações) — o arquivo não é versionado.

Para trocar de provedor não há nada a reiniciar: **Playlists → Adicionar
playlist** → cole a URL nova → **Usar**.

## Como usar

1. Abra `http://127.0.0.1:4300` — a **tela inicial** abre primeiro, com a
   **barra do topo do app** no lugar (ela é o cabeçalho de todas as telas, no
   **estilo Netflix**: o **menu** no **canto superior esquerdo**, a **lupa**, a
   **navegação em texto** — **Início**, **Canais**, **Filmes**, **Séries** —
   **centralizada**, com o item ativo em **pílula branca** (texto escuro) e a
   **marca “nox” no canto direito**).
   Na tela inicial vêm as **faixas horizontais** (que deslizam para o lado):
   - **Recomendados** — o que combina com o **histórico assistido** de filmes
     e séries, incluindo os títulos já terminados: as categorias dos títulos
     vistos (do mais recente para o mais antigo) e, dentro delas, títulos que o
     usuário ainda não assistiu.
   - **Filmes adicionados** e **Séries adicionadas** — o **começo do catálogo**
     do provedor quando lido do mais recente para o mais antigo, cada faixa com
     o seu tipo. Títulos repetidos (dublado/legendado, HD/4K) viram um cartão
     só: fica primeiro o título sem tag no fim; se não existir, fica a variante
     dublada.
   O clique num cartão abre a **página de detalhes** do título (o playback
   começa no “▶ Assista agora”). No rodapé da coluna fica a **validade da
   playlist, centralizada** (o app pergunta ao provedor — `user_info` do
   Xtream — e some com a linha quando não há dados); a página **Playlists**
   mostra o mesmo dado abaixo do título.
   A tela inicial **cabe na janela** com as três faixas: o conjunto delas fica
   **centralizado verticalmente** entre o topo e a validade da playlist, e os
   cartões se ajustam à altura disponível (até 170 px de largura; mínimo de
   104 px). Em janelas
   baixas, onde nem o mínimo cabe, a tela passa a **rolar na vertical** em vez
   de espremer os cartões. Quando uma faixa tem
   itens fora da tela, aparece um **botão circular discreto na borda direita**
   (o trilho reserva o espaço dele, então a seta não cobre o último cartão)
   para avançar; ele se desativa e deixa de interceptar cliques ao chegar ao
   fim. Os títulos
   usam até duas linhas. As obras sem capa mantêm as iniciais, mas recebem um
   placeholder visual próprio em vez de um retângulo liso.
   As faixas **nunca mostram conteúdo adulto** (nem quando o PIN do controle
   dos pais já foi informado).
   Para ver as faixas a tela precisa da playlist: a URL guardada no navegador
   é carregada automaticamente (o servidor já a tem em cache).
   Sem playlist carregada o aviso aponta o menu.
   - O **menu do canto superior esquerdo** guarda o que não é catálogo:
     **Playlists** (os provedores M3U salvos neste navegador) e
     **Configurações** (playlist, EPG e controle dos pais). O
     painel fecha com `Esc`, com clique fora ou ao escolher um item.
2. **Canais/Filmes/Séries** (na barra do topo): entram na biblioteca
   correspondente (carregando no ato a playlist salva, se houver).
   **Playlists** e **Configurações** moram no **menu do canto
   superior esquerdo**. O botão **Início** (topo) volta ao catálogo da tela
   inicial.
3. A playlist M3U (`get.php?...&type=m3u_plus`) é a que **você** adicionou em
   **Playlists → Adicionar playlist** — de **qualquer servidor**. Para trocar
   de provedor, é só adicionar a URL nova e usar.
4. Use as abas de biblioteca na barra do topo (**Canais / Filmes / Séries**) — a
   mesma barra é o cabeçalho do app: ela aparece na tela inicial, na biblioteca
   e na página de busca. Na tela inicial, a aba escolhida leva para a
   biblioteca correspondente. Cada aba
   tem categorias próprias. A **busca é global**: ao abrir a barra de busca
   (a lupa ou a tecla `/`) em **qualquer aba** — e em qualquer tela — o app
   abre a **página de pesquisa**, onde o resultado aparece: **canais**,
   **filmes** e **séries** do catálogo inteiro (a aba em cena não filtra a
   lista local). Fechar a página de pesquisa **apaga o termo** digitado.
   - A **navegação da barra** é só texto: os itens ficam com fundo
     arredondado ao passar o mouse e o item da seção em cena mantém a
     **pílula branca** (texto escuro). A pílula é um elemento solto sobre a
     navegação: quando a seção muda, ela **rola de um item para o outro**
     (0,3 s), em vez de saltar de um lugar para outro.
   - A **busca fica recolhida** atrás da lupa: o que aparece na barra, em
     repouso, é só o ícone. Clicar na lupa (ou apertar `/`) **abre a barra de
     busca com uma animação**: a barra abre **proporcionalmente para os dois
     lados** — a lupa **recua para a esquerda** e o campo **cresce para a
     direita**, passando da aba "Séries", de modo que o conjunto (lupa + barra)
     fica equilibrado em cima da navegação (que dá lugar para ele). Na
     página de busca, a lupa vira a **seta de voltar**. O campo é só o
     **contorno** (sem preenchimento), e no foco a borda acende em violeta.
   - **Canais**: lista de linhas (logo, nome, categoria e badge "agora") na coluna
     ao lado do player, com rolagem infinita. Ao **entrar na aba, ela abre no
     "Visto Recentemente"** (os canais que você assistiu) quando existe algum; sem
     histórico, **abre na primeira categoria do provedor** e o primeiro canal
     dessa categoria já começa a tocar — a lista nunca fica vazia esperando uma
     escolha. Clicar de novo na aba **Canais** volta para esse mesmo ponto de
     partida (sem reiniciar a stream que já está tocando); sair para
     Filmes/Séries (ou para a tela inicial) **encerra a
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
     largura toda do cartão e fica em **uma linha só**: nomes longos ganham
     reticências no fim, e o nome inteiro segue na dica (tooltip) do cartão.
     O **ano não aparece no título exibido** (cartão, página de detalhes e
     player): “Vingadores Últimato Encore (2026)” vira “Vingadores Últimato
     Encore”, e o ano solto no fim (“A Lei de Alicia 2026”) também some. Nomes
     que são só um número (“1917”, “2012”) e números que fazem parte do
     título (“Blade Runner 2049”) ficam intactos. O nome original (com o ano)
     continua guardado no `localStorage`, para o histórico e os favoritos.
     O **percentual do progresso** ("42%") só reserva espaço à direita nos cartões que o mostram. As capas são pedidas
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
     diferentes. Se a API não localizar a série ou não trouxer uma capa, o logo
     original da M3U é usado como reserva para não deixar o cartão vazio.
     **As iniciais do título ficam atrás da capa** (como placeholder):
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
     parou. É a categoria em que as abas **Filmes** e **Séries** abrem quando
     existe algo para continuar: você vê na hora o que parou de assistir (sem
     histórico, elas abrem na primeira categoria do provedor).
   No painel de categorias à esquerda há dois grupos fixos no topo — **Continue
   Assistindo** (só nas abas Filmes e Séries: os filmes e séries que você
   começou e não terminou, com a barra de progresso sobre o cartão e o episódio
   parado marcado; o player retoma de onde parou), **Favoritos** (só os
   itens marcados com a estrela; no catálogo a estrela aparece no canto da capa) e
   **Visto Recentemente** (só na aba Canais: os canais que você assistiu, do
   mais recente para o mais antigo) — seguidos pelas **categorias do
   provedor**, organizadas pela
   **API Xtream**: cada aba lista só as categorias do seu tipo (Canais vê as de
   `get_live_categories`, Filmes as de `get_vod_categories`, Séries as de
   `get_series_categories`), com a contagem real de itens. Na aba **Canais** a
   ordem é **Visto Recentemente → Favoritos** (o histórico abre a lista, então
   fica no topo); em Filmes e Séries, **Continue Assistindo → Favoritos**.
   **Cada aba abre
   com um conteúdo**: no **histórico do usuário** quando existe — Canais em
   **Visto Recentemente**, Filmes e Séries em **Continue Assistindo** — e, sem
   histórico, na **primeira categoria** do provedor (em Canais, com o primeiro
   canal tocando); clique numa categoria para ver o conteúdo dela — clicar de
   novo nela (ou em **Favoritos** / **Visto Recentemente** /
   **Continue Assistindo**) desliga o filtro.
5. O EPG (XMLTV) **carrega junto com a playlist**: quando o XMLTV pode ser
   derivado da URL da playlist (Xtream), o app troca os dois — não há campo para
   ele nas Configurações.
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
| Focar a busca | `/` |
| Trocar de canal (foco na lista) | `↑` / `↓` + `Enter` |
| Limpar a busca | `Esc` (com a busca focada) |
| Fechar a página de detalhes | `Esc` |
| Cancelar a edição de uma playlist | `Esc` (com a edição aberta) |

`Espaço` pausa/retoma em qualquer lugar (inclusive com uma linha da lista focada);
`Enter` é o que abre o item focado. Sair da biblioteca (voltar à tela inicial
ou abrir Configurações) **encerra o playback** e devolve a conexão ao provedor.

## Página de pesquisa (canais, filmes e séries)

A **página de pesquisa** é o resultado da busca: ela abre em **qualquer aba**
(a lupa ou a tecla `/` levam para lá) e traz os resultados em **três faixas
horizontais** — uma de **canais**, uma de **filmes** e uma de **séries**. Cada
faixa é **uma linha só**, com **barra de deslizamento horizontal**. Cada seção
só aparece quando tem resultado; sem nenhum, a página diz "Nenhum resultado
encontrado". A página usa os **mesmos recuos laterais** da tela inicial e
**centraliza verticalmente** o conjunto de seções no espaço disponível; quando
os resultados são maiores que a janela, a rolagem começa no topo, sem cortar
o primeiro resultado.

- **Campo vazio**: sem termo não há busca — a página mostra a **prévia** do
  catálogo: **até 9 canais**, **10 filmes** e **10 séries**, **uma faixa só para
  cada tipo e sem barra de deslizamento** (os cartões dividem a largura da
  linha). Na prévia de filmes e séries, títulos repetidos são deduplicados
  (fica primeiro a variante sem tag no fim; sem uma limpa, a dublada). A faixa
  dos **canais se ajusta à janela**: como o logo fica do lado
  esquerdo, o cartão precisa de ~190 px para o nome caber em duas linhas —
  então o app calcula quantos cabem (9 em 1920 px, 5 em 1100 px, 3 em 700 px)
  e a linha se refaz quando a janela muda de tamanho (sem pedir nada ao
  servidor).
- **Com termo**: a página mostra **todos os resultados** que o servidor
  encontra. Os cartões têm largura fixa (210 px nos canais, 150 px nas capas) e
  a faixa cresce para a direita — com a **barra de deslizamento horizontal**.
  As páginas do servidor (500 itens por pedido, o teto) vão entrando sozinhas
  até o total acabar — enquanto isso, o rodapé avisa "Carregando
  resultados…".
- **Todas as variantes quando há termo**: filmes e séries **não são
  deduplicados** na pesquisa com termo. Dublado, legendado, `HD`, `4K` e demais
  variantes aparecem como cartões separados, cada um com o próprio nome. O ano
  é retirado do título exibido; quando a mesma obra aparece com anos
  diferentes, o ano volta para distinguir os cartões. A contagem ao lado do
  nome da seção mostra o **total devolvido pelo servidor**, não uma quantidade
  de cartões deduplicados.
- **Canais**: a mesma linha da lista de canais (logo, nome e categoria), mas em
  faixa horizontal (cartão de largura fixa, nome em até **duas linhas**).
  Clicar no canal **leva de volta para a biblioteca, na aba "Canais"**, e o
  canal **começa a tocar** (a lista abre na categoria do canal escolhido; o
  autoplay da aba não troca o canal que o usuário acabou de escolher).
- **Filmes / Séries**: as capas no mesmo estilo do catálogo, em faixa
  horizontal (cartão de 150 px, proporção 2:3). Clicar num resultado abre a
  **página de detalhes** do título (veja a seção abaixo).

## Página de detalhes (Filmes/Séries)

Clicar numa capa do catálogo abre a **página de detalhes** no lugar da grade
(o painel de categorias continua à esquerda; `Esc` ou o botão **↩** devolvem o
catálogo). Escolher uma categoria no painel — uma do provedor, **Favoritos** ou
**Continue Assistindo** — também fecha a página de detalhes: o catálogo volta
a ser a tela principal.

O mesmo vale para a **página de pesquisa**: clicar num resultado (filme ou série)
abre a **página de detalhes** do título, e o playback só começa quando o
usuário aperta **▶ Assista agora**. Nesse caso o **↩** (e o `Esc`) **fecha a
página de detalhes e devolve para a página de pesquisa**, com o termo no campo
e os resultados que já estavam na tela intactos. Se o playback foi iniciado,
sair da tela cheia volta primeiro para os detalhes; o **↩** deles também
devolve para a pesquisa. Trocar de aba depois disso limpa o filtro herdado:
cada aba volta ao seu ponto de partida. A página se preenche com os metadados
que o provedor expõe na própria API Xtream (`player_api.php`) — a playlist M3U
não traz sinopse/elenco/nota, então o servidor busca sob demanda e faz cache
por alguns minutos:

- **Herói no estilo Netflix**: o *backdrop* do título ocupa a largura toda e o
  texto fica **sobre** a imagem — **título** primeiro e, logo abaixo, a linha
  de **tipo** (filme/série) com **duração** e **classificação**, a **nota em
  estrelas** (a nota do provedor, 0-10, preenche até 5 estrelas pela metade) e
  o **elenco** em texto corrido — nomes separados por vírgula, com **"e" antes
  do último**, e a **direção** no fim da mesma linha. O degradê escurece a esquerda e a
  base, para o texto ficar legível sobre qualquer imagem. A **página de
  detalhes é um painel com os cantos arredondados** (o raio vem do mesmo
  `--radius` do app, e o `overflow` corta o herói e o corpo nesses cantos) e o
  botão de voltar é um **botão redondo** (40 px de lado, raio 50%, sem
  contorno nem fundo — só o glifo `↩`, que ganha um **véu cinza claro** no
  hover; o anel de foco violeta
  continua marcando o foco de teclado);
- **▶ Assista agora** (toca o título escolhido; vira **▶ Continuar · T1E2**
  quando há progresso guardado), **Trailer** (abre o trailer do YouTube em nova
  aba — só aparece quando o provedor tem o link) e a **estrela** para favoritar
  (um ícone, vazado ou preenchido; é o mesmo favorito do cartão do catálogo);
- **Corpo enxuto**: só a **sinopse** (texto completo, uma vez só) e a grade de
  episódios — sem ficha técnica, sem poster lateral e sem painel de JSON;
- **Séries**: as temporadas viram um **select** ("Temporada 1") sozinho acima
  da grade, e os episódios
  formam uma **grade vertical** — cada episódio ocupa a **largura toda**, com a
  **capa 16/9 à esquerda** e, à direita, o **número** (`T1 · E2`), o **título**,
  a **sinopse** e, quando o provedor traz, etiquetas de **legendas** e de
  **fonte direta** (duração, a data de estreia, o formato do arquivo e o
  bitrate não são etiquetas).
  Clicar num episódio toca
  aquela gravação; o que tem progresso guardado fica marcado, com a barra sobre
  a capa e o percentual. A página **abre na primeira temporada** ("Temporada 1",
  já selecionada no select) e **nenhum episódio vem pré-selecionado**: a grade
  começa neutra, e só o que o usuário escolher toca.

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
| `get_series_info` → `seasons` | uma ficha por temporada: **nome**, **capa**, **data de estreia**, **total de episódios**, **nota** e **resumo** (data de estreia, total e nota aparecem na dica de cada opção do select de temporada) |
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

Acessível pelo **menu do canto superior esquerdo** (na biblioteca ou em
qualquer tela) — item **Configurações**. Os cards são **Ocultar categorias**
(Canais, Filmes e Séries), **Classificação** (ordem das categorias de Canais),
**Controle dos pais**, com a troca do **PIN** que abre as categorias adultas
(atual, novo e confirmação), e **Limpar histórico**, com um botão para cada
tipo de lista.

A URL da playlist não fica mais na tela: o app carrega a última URL salva neste
navegador (a que o usuário adicionou em **Playlists**). Trocar ou gerenciar
provedores é na página de **Playlists** (entradas já salvas).

**Ocultar categorias.** O card tem uma linha para cada biblioteca (**Canais**,
**Filmes** e **Séries**). Clicar na linha abre um diálogo com **todas as
categorias** daquela aba, com a contagem de itens de cada uma; as que já estão
ocultas aparecem marcadas. O diálogo tem **Selecionar todos** (que vira
**Desmarcar todos** quando tudo está marcado), **Confirmar** e **Cancelar**
(que descarta a seleção). Clicar fora do cartão ou apertar `Esc` também
cancela. As categorias ocultas somem do painel de navegação, mas continuam no
provedor — nada é apagado. Se a categoria aberta for ocultada, a aba passa
para a primeira categoria visível; quando todas estão ocultas, o painel
mostra um aviso em vez de ficar vazio. A preferência é **por playlist**
(`localStorage: iptv:hiddenCategories:<escopo>`, como favoritos e histórico):
trocar de provedor não mistura as escolhas, e chaves de categorias que não
existem mais são descartadas. Categorias adultas trancadas também podem ser
ocultadas — elas deixam de aparecer, com ou sem PIN.

**Classificação das categorias de Canais.** O card **Classificação** define a
ordem do **painel de categorias** da aba Canais: **Padrão do provedor** (a
ordem da API), **A-Z** ou **Z-A** (sem diferenciar maiúsculas/minúsculas e
acentos). A escolha vale só para Canais — Filmes e Séries continuam na ordem do
provedor — e fica no navegador (`localStorage: iptv:channelSort`).

**Limpar histórico.** O card **Limpar histórico** mostra quantos itens há em
cada lista (“3 canais vistos · 1 filme em andamento · 1 série em andamento”) e
tem um botão para cada tipo: **Limpar canais** apaga o **Visto Recentemente**;
**Limpar filmes** e **Limpar séries** apagam o **progresso do VOD** do tipo
correspondente, mantendo o outro. Como as listas são por playlist (cada uma tem
a sua chave no `localStorage`), os botões apagam o histórico de **todas as
playlists** deste navegador. Os **favoritos** não são apagados. Depois do
clique, a memória da aba é limpa junto: contadores e listas somem na hora, e
o app avisa no rodapé. Cada botão só fica habilitado quando há algo do seu
tipo para apagar.

**Controle dos pais (PIN).** Toda categoria com conteúdo adulto fica
**trancada**: ela continua visível na navegação (com um cadeado ao lado do
nome), mas clicking nela abre um diálogo que pede o **PIN**. O PIN padrão é
**`0000`** e pode ser trocado no card **Controle dos pais** das Configurações
(PIN atual + novo + confirmação). Detalhes:

- O campo **PIN atual** mostra a dica **`Padrão (0000)`** enquanto o PIN
  ainda for o padrão; depois da troca a dica vira `PIN atual`, porque o
  valor novo só existe na mão de quem trocou.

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
- Os **históricos nunca mostram conteúdo adulto**, mesmo depois de informar
  o PIN: **Visto Recentemente** (canais vistos), **Continue Assistindo**
  (filmes/séries em andamento) e o **histórico completo de assistidos** (base
  das recomendações) são validados pelo servidor e excluem os itens adultos.
  Eles também não são gravados nem restaurados automaticamente; uma entrada
  adulta de uma versão anterior é removida do histórico do navegador.
- A **tela inicial nunca mostra conteúdo adulto** — nem com o PIN já
  informado. Para isso o servidor marca cada item adulto (`adult: true` no
  item devolvido pela API) e o app filtra todas as faixas da tela inicial
  (*Recomendados*, *Filmes adicionados*, *Séries adicionadas*).
- O PIN nunca sai do servidor pela API: `/api/parental` devolve só o estado
  (`required`, `padrao`) — se o PIN ainda é o padrão `0000` ou já foi
  personalizado.

Tudo o mais saiu da tela: o EPG (XMLTV) carrega sozinho a partir do
`config.json` do servidor, e volume, favoritos, histórico e atalhos ficam
resolvidos no player e no `localStorage`.

`Esc` (ou o botão **Início** na barra do topo) volta para a tela de onde a
página foi aberta.

## Página de Playlists

Acessível pelo **menu do canto superior esquerdo** (tela inicial ou
biblioteca) — item **Playlists**. A página cuida
de **vários provedores M3U** no mesmo navegador:

| Card | O que faz |
|---|---|
| **Salvas** | A lista: as playlists que o **usuário** adicionou neste navegador (de qualquer servidor) |

O botão **Adicionar playlist** (no topo da página, alinhado à esquerda, abaixo
do título) abre um formulário curtinho
— nome (opcional) + URL — no topo do card: **Adicionar** salva a playlist na
lista e passa a usá-la; **Cancelar** (ou `Esc`) fecha o formulário sem mudar
nada.

- A navegação da barra do topo aparece em **todas** as telas (inclusive em
  Configurações e Playlists): escolher **Canais / Filmes / Séries** leva para a
  biblioteca com aquela aba ativa.
- Cada entrada mostra o **nome**, o **endereço sem a credencial** (host +
  caminho — o `username`/`password` da query string não vai para a tela) e o
  estado: **Em uso** ou os botões **Usar**, **recarregar**
  (ícone de setas circulares), **editar** (ícone de lápis) e **remover** (ícone
  de lixeira).
- **Usar** troca a playlist: o servidor entrega a que ainda está no cache
  (TTL de 30 min) sem baixar os 76 MB de novo; o EPG acompanha a troca quando
  o XMLTV pode ser derivado da URL (`get.php` → `xmltv.php`, provider Xtream).
- **Recarregar** (setas circulares) baixa a playlist de novo do provedor,
  ignorando o cache de 30 min do servidor. A playlist **em uso** recarrega o
  catálogo no app; as outras só renovam o cache do servidor (o **Usar** passa a
  trazer a versão nova). O ícone gira enquanto o provedor responde e o app
  avisa no fim.
- **Editar** (lápis) transforma a própria linha em um formulário (nome + URL),
  com `Salvar` / `Cancelar`; `Esc` cancela a edição antes de fechar a página.
- **Remover** (lixeira) apaga a entrada da lista e **limpa o cache daquela
  playlist** (índice em memória, EPG e arquivos em disco — as outras playlists
  não são afetadas); se ela estava em uso, o app volta para a primeira que
  sobrou (se houver alguma — não há playlist padrão).
- A lista não tem limite. Ela vive no `localStorage` (`iptv:playlists`), junto
  com a playlist ativa (`iptv:playlistUrl`); favoritos e progresso de VOD já são
  escopados por playlist, então trocar de provedor não mistura as listas.
- Como não existe playlist padrão, **a URL guardada no navegador é a única
  fonte**: para trocar de provedor, basta **Adicionar playlist** e **Usar**.
- A página é uma **lista curta**: o card **Salvas** acompanha a largura legível
  das Configurações (720 px, sem ocupar a tela inteira) e cada linha é
  compacta (nome, endereço e ações numa faixa só).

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
  `/api/epg*`, `/api/status`, `/api/health`, `/api/probe`, `/api/proxy`) e
  arquivos estáticos.
  As rotas de conteúdo aceitam o header **`X-Parental-Pin`**: com o PIN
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
  Também filtra destinos link-local/metadata (SSRF) e faz o **fallback de
  User-Agent** (provedores que recusam o UA de navegador respondem 404: o
  pedido é refeito sem ele). O helper `fetchJson`
  (usado pela `player_api.php`) também passa por aqui — com o `res.json()`
  do undici, um timeout no meio da leitura deixava a promessa pendurada
  para sempre e o pedido do navegador nunca mais respondia.
- `lib/diskcache.js` — cache em disco da playlist bruta (a M3U) e do EPG, na
  pasta `.cache/`. É o que permite ao servidor reconstruir o índice sem o
  provedor (quando ele sai do ar, ou quando o servidor reinicia).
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
- `lib/adult.js` — detecção de conteúdo adulto: marca, uma única vez por carga,
  as categorias adultas (rótulo do provedor, ou o grupo da M3U sem API) e os
  itens com marca explícita no título. Produz os conjuntos que o servidor
  consulta por pedido (`adultIndexes` por posição, `adultIds` por id) — e o
  conjunto `adultCategoryKeys`, que marca no resumo quais categorias ficam
  trancadas atrás do PIN do controle dos pais. O `adultIds` também vira a
  marca `adult: true` no item devolvido pela API: é ela que permite à tela
  inicial esconder o conteúdo adulto.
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
  retoma. A **tela inicial** (as **faixas horizontais** e a **validade da
  playlist**) é montada pelo `app.js` (`renderHome`).

- `public/js/titulo.js` — regras puras dos títulos de filmes e séries
  (testadas em `tests/titulo.test.js`): limpeza dos nomes do provedor, remoção
  do ano apenas na exibição, chaves de comparação e escolha da variante
  preferida na deduplicação (**sem tag no fim → dublada → demais tags**). A
  pesquisa não usa essa deduplicação: ali todas as variantes continuam
  visíveis.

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
- A playlist bruta (a M3U como veio do provedor) também fica **em disco**, na
  pasta `.cache/` (fora do versionamento). Ela é gravada depois de cada
  download bem-sucedido e é o que permite ao servidor **reconstruir o índice
  sem o provedor**: ao subir, o servidor restaura do disco o índice das
  playlists que o **usuário** já usou, e se o provedor falhar no meio de uma
  recarga, o índice em cache é devolvido em vez de um erro 502. A resposta sai
  marcada com `stale: true` e o app avisa que o catálogo pode estar desatualizado.
  - O nome do arquivo é o **hash da URL**: a URL da playlist carrega usuário e
    senha, e as credenciais não ficam no nome do arquivo nem no `meta.json`.
  - Como o servidor não tem playlist padrão, ele guarda as URLs já usadas em
    `.cache/urls.json` (fora do versionamento) — é essa lista que alimenta o
    boot. O arquivo é local e a pasta `.cache/` já guarda o M3U com as URLs dos
    streams (com credenciais) do mesmo provedor.
  - São guardadas as 2 cópias mais recentes de cada tipo (a M3U real tem
    ~76 MB). Apagar a pasta `.cache/` é seguro: ela se reconstrói no próximo
    download.
  - Excluir uma playlist na página **Playlists** chama `POST /api/cache/clear`
    (`{ url, epgUrl }`): o servidor descarta o índice em memória, o progresso,
    a programação e os dados do provedor daquela URL e apaga os arquivos dela
    no disco (o cache das outras playlists fica).
  - `node scripts/seed-disk-cache.mjs` semeia o cache a partir de um servidor
    que já está no ar (útil para não perder o catálogo num reinício).

### Robustez com o provedor

O provedor recusa conexões em rajada: um 502 ou um timeout no meio do download
dos 76 MB da playlist (ou dos 15 MB do EPG) acontecia com frequência suficiente
para atrapalhar. O player se defende em três camadas:

| Camada | Comportamento |
|---|---|
| **Servidor** (`fetchTextWithRetry`) | Repete o download **3 vezes**, com espera crescente (1 s, 2 s). A mensagem da tentativa aparece em `/api/status` e no rodapé da biblioteca. |
| **Servidor** (`comTentativa`) | As consultas à `player_api.php` (detalhes de filme/série, validade da conta) repetem 1× quando falham. |
| **Browser** (`repetirCarga`) | Se a carga automática da playlist/EPG falhar ao abrir o app, ela repete por mais duas rodadas (4 s e 8 s depois), sem travar a abertura. |

Falhas **definitivas não são repetidas**: 4xx (senha errada, URL inexistente,
conta bloqueada) exige ação do usuário — insistir só gasta tempo e conexões.
Só 5xx, timeout e conexão derrubada no meio do download são tratados como
passageiros. A única exceção é o **fallback de User-Agent** (abaixo), que
acrescenta um pedido e nada mais.

### O provedor que responde 200 com o corpo vazio

Alguns provedores **geram o arquivo sob demanda** (o XMLTV com a grade dos
canais é o caso mais comum) e, quando a geração estoura o tempo limite deles,
respondem **HTTP 200 com zero bytes**. O download "funcionou", mas não veio
nada — e o app ficaria sem programação (ou sem catálogo), sem nem tentar de
novo.

Por isso o servidor **valida o conteúdo** depois do download: uma M3U sem
`#EXTM3U`/`#EXTINF` e um XMLTV sem `<channel>`/`<programme>` são tratados
como falha passageira, e o download é refeito (até 3 tentativas, com espera
crescente). A resposta só é considerada boa quando o conteúdo tem cara de
M3U ou de XMLTV.

A URL da playlist/EPG só é gravada no `localStorage` **depois** de a carga dar
certo. Antes, uma falha do provedor no primeiro uso desativava o
auto-carregamento para sempre: a URL ficava salva, o app entendia que já
tenha carregado e exigia um clique manual em "Carregar" a cada nova abertura.

A carga da playlist e a do EPG são independentes: um EPG que falhou não impede a
carga automática do EPG na abertura seguinte. Como não há playlist padrão, a URL
guardada no navegador é a única fonte — para voltar a um outro provedor, use
**Playlists → Adicionar playlist** (ou limpe a chave correspondente do
`localStorage`: `iptv:playlistUrl` / `iptv:epgUrl`).

### O provedor que recusa o User-Agent de navegador

Alguns provedores respondem **404 a qualquer pedido que se pareça com um
navegador** (eles atendem só clientes de linha de comando — `curl`,
`python-requests` — e recusam o resto). Com o UA de navegador, todo stream
voltava 404 e **nada tocava**: o proxy só ouvia "404 page not found".

Por isso o cliente HTTP do servidor (`lib/upstream.js`) faz um **fallback**:
quando o provedor responde 403/404, o pedido é refeito **sem o
`User-Agent`** — uma única vez, nunca em laco. Provedores que exigem um UA de
navegador (hotlink protection) continuam sendo atendidos na primeira
tentativa.

### O tipo da fonte: MPEG-TS, HLS ou arquivo

A URL do canal nem sempre tem extensão: o provedor entrega MPEG-TS em
`/usuário/senha/id`, e só o primeiro byte diz o que é. Sem essa informação o
player assumia HLS, não achava manifesto e ficava parado.

Por isso existe o **`/api/probe?url=`**: o servidor abre a conexão, olha o
`Content-Type` e fecha na hora. O app consulta o endpoint antes de tocar um
canal de URL sem extensão e escolhe o motor certo (`mpegts.js`, `hls.js` ou o
`<video>` puro). O resultado fica em cache no navegador — o tipo de um canal
não muda. Se a sondagem falhar, o app ainda cai no HLS e, se o manifesto não
vier, tenta o MPEG-TS.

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
| Símbolo do app (`logo.svg`) | `#A452F4` → `#7D3EF2` → `#5C2CEE` → `#4A18EE` (a mesma lua da marca) |
| Favicon (`favicon.png`) | `#A452F4` → `#7D3EF2` → `#5C2CEE` → `#4A18EE` (a lua dentro do “o” da logo) |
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

A **marca visível no app** é o lockup **"nox"**, em caixa baixa, com a lua
crescente **dentro do "o"** — no vazado da letra, encostada à esquerda. A arte
oficial é usada como imagem (`public/img/nox.png`), recortada do PNG da marca:
assim a fonte, o desenho e o gradiente da lua ficam idênticos ao original. O
gradiente da lua vai do violeta claro no alto-esquerda (`#A452F4`) ao violeta
profundo embaixo-direita (`#4A18EE`), passando por `#7D3EF2` e `#5C2CEE`. O
nome **inteiro é branco suave** (`#F5F3FA`).

**Composição:** a lua não substitui o "o" — o "o" continua inteiro, e a lua
aparece no buraco da letra. A imagem fica no **canto superior direito da barra
do topo** (`topbar-end` / `.brand`), com altura de `18px` e escala sozinha
(`width: auto`).

A **marca é o cabeçalho do app**: a barra do topo é o cabeçalho de todas as
telas e a logo “nox” fica sempre no canto direito, ao lado do menu (canto
esquerdo) e da navegação centralizada. A tela inicial **não repete** o lockup:
ela abre com as faixas horizontais (e, sem playlist, com o aviso).

O **símbolo do app** (`public/img/logo.svg`) é a **mesma lua crescente** do
lockup, no mesmo gradiente — sem o triângulo de play antigo. O favicon
(`public/img/favicon.png`) é a **logo “nox” completa**, com a lua dentro do
“o”, centralizada sobre a caixa preta profunda (`#09090D`) com cantos
arredondados, para continuar legível em aba clara.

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
`requiresPin` sem PIN, PIN errado, categoria abrindo com o PIN certo,
conferência do PIN e troca gravando no `config.json`) e testes de integração
da API — inclusive a regressão da porta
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
- **Provedor fora do ar**: quando o provedor não responde, o app continua
  funcionando com o **índice em cache** (o da memória ou o reconstruído do
  cache em disco) e avisa no rodapé que o catálogo pode estar desatualizado.
  O que não volta sem o provedor são os **detalhes de filme/série** (temporadas
  e episódios vêm da `player_api.php`) e a **validade da conta**.
- **Canais ao vivo sem extensão na URL**: o provedor entrega MPEG-TS em
  `/usuário/senha/id`. O app sonda o `Content-Type` da fonte antes de tocar
  (uma requisição por canal, com cache) para escolher o motor certo.

## Notas técnicas

- **A barra do topo é uma grade de três colunas** (`1fr auto 1fr`): a lupa +
  navegação fica na coluna do meio, **exatamente centralizada** na barra, e a
  terceira coluna (à direita) carrega a **marca “nox”** (`topbar-end` /
  `.brand`, 18 px de altura). A arte da marca (`.brand-logo`) tem **6 px de
  padding à direita**, para o “nox” não encostar na borda da barra.
- **A faixa enxuuta das páginas** (`.topbar.compact` — a barra do topo do app,
  que aparece na tela inicial, na biblioteca, nas configurações, nas playlists
  e na busca) tem **6 px de padding vertical** (o `.topbar` base tinha 12 px):
  com o recuo lateral em `clamp(16px, 3vw, 40px)`, a barra fica com 50 px de
  altura em vez de 62 px.
- **O menu não se move entre telas**: o recuo lateral da barra é **o mesmo em
  todas elas** (`clamp(16px, 3vw, 40px)` dos dois lados — o mesmo recuo do
  catálogo da tela inicial), então o botão de menu fica parado quando o app
  muda de página, com margens iguais à esquerda e à direita. Os itens da
  navegação são **só texto** (14,5 px,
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
  navegação (`position: absolute`, com `width` e `transform` animados) — a
  navegação dá lugar (`visibility: hidden`, que preserva o espaço) e a barra
  abre **dos dois lados**: a lupa **recua para a esquerda** e o campo **cresce
  para a direita**, passando da aba "Séries", para o conjunto (lupa + barra)
  ficar equilibrado em cima da navegação.
- **As medidas da barra são em pixels, e não em `calc()`**: o Chrome não
  interpola a `width` de/para `calc(100% …)` (a barra saltaria para o tamanho
  final, sem animação). Por isso o JS mede tudo antes de abrir
  (`medirBarraBusca()`) e escreve duas variáveis no `.topbar-center`:
  `--busca-recuo` (quanto a lupa recua) e `--busca-largura` (a largura final
  do campo). O recuo é o **menor dos espaços livres** — o da esquerda (até o
  botão de menu) e o da direita (até a **marca**, quando ela está na mesma
  linha do grupo do meio) —, limitado a 120 px: assim a barra cresce
  **proporcionalmente** em qualquer largura, sem nunca invadir o menu nem a
  logo. A barra também é remedida quando a janela muda de tamanho.
- **A tela inicial tem faixas horizontais**: a coluna abre com as **faixas**
  (*Recomendados*, *Filmes adicionados*, *Séries adicionadas*) e o rodapé
  fecha com a **validade da playlist** (a
  marca “nox” fica na barra do topo, no canto direito, e não se repete aqui).
  A coluna usa a **largura toda** da tela (o recuo lateral é o mesmo padding da
  tela inicial, `clamp(16px, 3vw, 40px)`): não sobra margem vazia nas
  laterais, e cada faixa mostra mais cartões de uma vez. Quem desliza é
  **cada faixa, na horizontal** (o mesmo trilho `.vod-grid` da página de
  busca); a tela inteira só rola na vertical quando as faixas não cabem. O conjunto delas é centralizado verticalmente no espaço disponível, mantendo a validade no rodapé.
- **Os cartões encolhem para as faixas caberem**: o JS mede o espaço que sobra
  para as faixas (após o título de cada uma, o espaçamento entre elas e a linha
  de validade) e escreve a largura do cartão na variável `--home-cartao` (o
  poster é 2:3, então a altura da faixa define a largura). Com poucas faixas o
  cartão pode chegar a 170 px; com as três, ele encolhe até caber (mínimo de
  104 px; abaixo disso a tela passa a rolar em vez de ficar ilegível). O
  cálculo é refeito quando a janela muda de tamanho e quando a linha de
  validade aparece.
- **Os “Recomendados” saem do histórico**: o app guarda um **histórico
  completo** de filmes e séries assistidos (inclusive os que foram até o fim;
  o “Continue Assistindo” só mantém os inacabados), pergunta ao servidor a
  **categoria** de cada título e monta a faixa com o conteúdo dessas categorias
  (até 4 categorias, 16 cartões), fora os títulos já assistidos — a comparação
  ignora acentos, pontuação, ano e tags de idioma/qualidade. **“Filmes
  adicionados”** e **“Séries adicionadas”** são a **primeira página** do
  catálogo de cada tipo, porque o catálogo de Filmes/Séries é listado **do mais
  recente para o mais antigo** (o fim da playlist é o que entrou por último);
  títulos repetidos (dublado/legendado, HD/4K) viram um cartão: fica primeiro
  o título sem tag no fim; se não existir, fica a variante dublada. Os conjuntos
  são guardados por playlist: a tela não refaz os pedidos a cada visita.
- **O catálogo de Filmes e Séries vai do mais recente para o mais antigo**: as
  abas usam o **fim da playlist** (a ordem em que os títulos entraram) como
  começo da lista e seguem até o início do catálogo. Canais ao vivo e
  resultados de busca mantêm a ordem do provedor.
- **A tela inicial não mostra conteúdo adulto**: o servidor marca cada item
  adulto (`adult: true` no item da API) e o app descarta os marcados nas
  faixas. Os “Recomendados” partem do histórico guardado no navegador, mas a
  validação é feita no servidor (`/api/channels/ids`): um item que não é
  confirmado como seguro fica de fora — assim a tela inicial fica limpa mesmo
  com o PIN do controle dos pais já informado.
- **A capa que falha vira iniciais** (no catálogo da biblioteca): se a imagem
  do provedor não carrega (link morto, 403 de hotlink), o cartão mostra as
  iniciais do titulo no lugar — a coluna não desmonta.
- **O que nao e catalogo mora no menu do canto superior esquerdo**:
  **Playlists** e **Configuracoes**. O painel e solido
  (`--panel-2`, sobre o conteudo), ancorado no botao, e fecha com `Esc`, com
  clique fora ou ao escolher um item; ao abrir, o foco vai para o primeiro
  item.
- **A tela inicial nao tem luz ambiente**: o fundo e o preto profundo
  (`--nox-bg`), sem gradiente nem halo — quem tem a luz ambiente e o **palco
  do player** (duas manchas violeta que derivam pelo fundo, ciclos de **18 s**
  e **24 s**, em `transform` apenas), como o "ambiente" do YouTube.
- **A tela inicial e um landmark `main`** (a biblioteca tambem e, mas fica
  escondida enquanto ela esta visivel): o leitor de tela sempre tem um unico
  ponto de entrada, e a tela vazia explica em texto o que falta.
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
- A **página de pesquisa** é a exceção: as três seções (Canais, Filmes e
  Séries) são **faixas horizontais** — `display: flex` sem quebra e
  `overflow-x: auto`. Com termo, cada cartão tem largura fixa (canais 210 px,
  filmes/séries 150 px) e a faixa cresce para a direita (é o que dá a barra de
  deslizamento). Sem termo (a prévia: até 9 canais, 10 filmes e 10 séries), os
  cartões **dividem a largura da linha** (`flex: 0 1 calc((100% - gaps) / N)`)
  — assim a faixa cabe inteira e **não tem barra**. A faixa dos canais é a
  única que se adapta à largura da janela: o app calcula quantos cartões de
  ~190 px cabem e publica isso em `--n` (o CSS divide a linha por esse
  número); quando a janela muda, a faixa é redesenhada com os canais já
  carregados. As grades do catálogo seguem o cálculo de
  `--vod-cols` (o `app.js` publica a contagem de colunas conforme a largura).
  O `.search-page` repete o `padding` da `.home` e o `.search-page-body` usa
  `justify-content: safe center`: o resultado fica centralizado como as faixas
  da tela inicial, mas uma lista longa continua começando pelo topo ao rolar.
  Os títulos das seções compartilham a tipografia de `.home-faixa-titulo`.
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
- O **histórico completo de assistidos** (a base dos “Recomendados”, inclusive
  com os títulos terminados) fica em `iptv:watched:<hash da URL>`, um registro
  por título e do mais recente para o mais antigo (máximo de 200). Ele também
  é escopado por playlist e nunca guarda conteúdo adulto.
- O histórico de canais ("Visto Recentemente") segue a mesma regra: ids em
  `iptv:recent:<hash da URL>`, do mais recente para o mais antigo (máximo de
  40). Os dados do canal vêm do servidor por `POST /api/channels/ids`, então o
  storage guarda só os ids (como nos favoritos).
- Os botões **Limpar canais**, **Limpar filmes** e **Limpar séries** das
  Configurações apagam as chaves `iptv:recent:*` (canais) e filtram as chaves
  `iptv:progress:*` e `iptv:watched:*` pelo tipo da entrada (filmes ou séries)
  de **todas** as playlists do navegador — o histórico e o "Continue
  Assistindo" não ficam guardados em nenhum provedor. Os favoritos
  (`iptv:favorites:*`) ficam como estão.
- No servidor, o cache da playlist/EPG vive em memória (TTL de 30 min) e em
  disco, na pasta `.cache/` (fora do versionamento): a M3U bruta, o XMLTV e a
  lista de URLs já usadas (`.cache/urls.json`). Nada disso é enviado ao
  navegador — o `/api/health` só mostra o **resumo** do cache (sem URL e sem
  credencial).
- Somente local por design: bind em `127.0.0.1:4300`. Para rede interna, mexa em
  `HOST`/`PORT` no topo do `server.js` (aí o proxy passa a ser acessível por
  quem estiver na rede — avalie as implicações de credenciais).

## Provedores que bloqueiam IP de datacenter (Cloudflare/Vercel)

Alguns painéis de IPTV **recusam requisições vindas de datacenter** (Cloudflare
Workers, Vercel Functions): respondem `403`, `404` ou `429` em vez do conteúdo.
Não é bug do player — é o provedor recusando a rede de saída.

Como o navegador não consegue baixar a playlist sozinho (o provedor não manda
CORS), o player sempre depende de um proxy. O site publicado tem **dois**:

| Ordem | Proxy | Saída |
|---|---|---|
| 1ª | Cloudflare Worker (`workerBaseUrl`) | IP do Cloudflare |
| 2ª | Serverless Function da Vercel (`/api/raw`, `/api/proxy`) | IP da Vercel |

Quando a primeira base falha, `public/js/runtime-config.js` gira para a segunda
e o site continua. Ainda assim, um provedor que bloqueia **todas** as redes de
datacenter não funciona pelo site publicado.

### Solução gratuita: rodar o servidor na sua casa

O repositório já tem o servidor Node (`server.js`), que faz o proxy a partir do
**seu IP residencial** — o provedor responde normalmente:

```bash
cd web
npm start          # http://127.0.0.1:4300
```

Para usar de outro aparelho da rede (celular, TV), suba escutando em todas as
interfaces:

```bash
cd web
HOST=0.0.0.0 npm start
# http://192.168.x.x:4300
```

### Solução gratuita: URL pública com Cloudflare Tunnel

Para acessar de qualquer lugar (e manter o proxy na sua rede):

```bash
# instala o cloudflared (winget install --id Cloudflare.cloudflared)
cd web
npm start
cloudflared tunnel --url http://127.0.0.1:4300
```

O comando imprime uma URL `https://algo.trycloudflare.com` que serve o player
inteiro (site + proxy). Requisitos: o PC precisa estar ligado e o túnel é
temporário (a URL muda a cada reinício).

## Publicação gratuita (Vercel + Cloudflare)

O site publicado não tem servidor de aplicação: a Vercel serve apenas a pasta
`public/` (HTML, CSS, JS e `public/lib/*`) e o único backend é um Cloudflare
Worker, que faz proxy de M3U, EPG, JSON Xtream, capas e streams.

- Site: <https://noxplayer-web.vercel.app>
- Worker: <https://nox-player-proxy.nox-player-worker.workers.dev>

Como as peças se encaixam:

- `public/index.html` define `window.NOX_CONFIG.workerBaseUrl`; é essa URL que o
  player usa em `/raw` (playlist, EPG, Xtream e imagens) e `/proxy` (streams,
  com Range, reescrita de HLS e reconexão MPEG-TS).
- Em qualquer host que não seja `localhost`/`127.0.0.1`, o `api.js` usa o
  **catálogo local** (`public/js/local-api.js`): cada navegador baixa, indexa e
  pesquisa a playlist que o usuário informou, guarda o índice no IndexedDB e
  nada é enviado a um servidor. O `server.js` continua existindo só para
  desenvolvimento e testes.
- O Worker não interpreta nem armazena playlist. O secret `ALLOWED_ORIGINS`
  restringe o CORS à URL da Vercel; sem ele, o Worker libera qualquer origem
  (API pública). Cada redirect é revalidado contra destinos privados (SSRF).
- O cache da playlist fica no navegador. O deploy envia só os arquivos de
  `public/` — o `.vercelignore` deixa `worker/`, `tests/`, `node_modules/` e o
  cache local de fora.

### Republicar

```bash
cd web/worker
npx wrangler deploy        # publica o Worker e imprime a URL
cd ..
npx vercel deploy --prod   # publica o site (a partir de web/)
```

O projeto Vercel `noxplayer-web` está com **Root Directory = `web`**, então
qualquer deploy — pela CLI dentro de `web/` ou por Git — usa esta pasta como
raiz e publica `web/public/`.

Ao trocar a URL do Worker (outra conta ou subdomínio), atualize
`window.NOX_CONFIG.workerBaseUrl` em `public/index.html` e o secret
`npx wrangler secret put ALLOWED_ORIGINS` com a origem do site.

## Versão para Roku TV

O canal nativo para Roku fica fora desta pasta, em
[`roku/`](../roku/README.md): canal SceneGraph + BrightScript, instalado por
sideload, sem playlist padrão.


## Páginas legais (`public/legal/`)

Pré-requisito na publicação de canais: o canal precisa declarar três URLs.
Elas ficam em `public/legal/` e são publicadas junto com o site:

| Arquivo | URL publicada |
|---|---|
| `public/legal/privacy.html` | `https://noxplayer-web.vercel.app/legal/privacy` |
| `public/legal/terms.html` | `https://noxplayer-web.vercel.app/legal/terms` |
| `public/legal/about.html` | `https://noxplayer-web.vercel.app/legal/about` |
| `public/legal/index.html` | `https://noxplayer-web.vercel.app/legal` (índice, `noindex`) |

O layout comum está em `public/css/legal.css`. Os textos deixam claro que o
app **não hospeda, não seleciona e não distribui conteúdo** (só abre a
playlist que o próprio usuário informa) e que **nenhum dado pessoal é
coletado** — a URL da playlist fica apenas no aparelho.

Para republicar o site depois de alterar essas páginas:

```powershell
npx vercel deploy --prod   # envia public/ (inclui /legal/)
```
