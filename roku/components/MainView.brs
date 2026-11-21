' Tela única do canal: configuração, carregamento, início, busca e detalhe.
' O usuário informa a URL da playlist do provedor dele; nada é pré-configurado.

sub init()
  ' Group não tem width/height (só Scene/Rectangle): a tela usa 1280x720
  ' por convenção e os filhos são posicionados em coordenadas absolutas.
  m.task = m.top.findNode("apiTask")
  m.task.observeField("result", "onTaskResult")

  m.ui = CreateObject("roSGNode", "Group")
  m.top.appendChild(m.ui)

  m.queue = []
  m.running = false
  m.current = invalid

  m.mode = "setup"
  m.view = "setup"
  m.savedUrl = readSavedUrl()

  m.creds = invalid
  m.live = []
  m.movies = []
  m.series = []
  m.episodes = []
  m.catLive = {}
  m.catVod = {}
  m.catSeries = {}
  m.detailItem = invalid
  m.searchTerm = ""
  m.list = invalid
  m.player = invalid
  m.urlDialog = invalid
  m.searchDialog = invalid

  m.deepLink = invalid
  m.deepLinkAuto = false
  m.deepLinkSeries = ""

  showSetup()

  if m.savedUrl <> ""
    if m.statusText <> invalid then m.statusText.text = "Conectando..."
    connect(m.savedUrl)
  end if
end sub

' ------------------------------------------------------------------
' Deep linking (roku://...): abre o conteudo direto, sem tela inicial
' ------------------------------------------------------------------

' Recebido da Scene (parâmetros da abertura ou roInputEvent).
sub onDeepLink()
  args = m.top.deepLink
  if args = invalid then return
  m.deepLink = args
  resolveDeepLink()
end sub

' Chamado quando o catálogo termina de carregar (ver em finishLoading).
sub resolveDeepLink()
  args = m.deepLink
  if args = invalid then return

  contentId = dlValue(args, "contentId")
  if contentId = ""
    m.deepLink = invalid
    return
  end if

  ' URL direta: toca sem depender de playlist
  if isUrl(contentId)
    m.deepLink = invalid
    openPlayer([contentId], "Reproducao rapida")
    return
  end if

  ' Sem playlist carregada: entra na demonstração para poder tocar o item.
  ' Necessário porque o testador da Roku abre o app numa TV sem playlist.
  if m.creds = invalid
    if m.deepLinkAuto
      m.deepLink = invalid
      return
    end if
    m.deepLinkAuto = true
    showLoading("Abrindo playlist de demonstracao...")
    connect(demoPlaylistUrl())
    return
  end if

  item = findById(m.movies, contentId)
  if item <> invalid
    m.deepLink = invalid
    openPlayer(movieCandidates(m.creds, item.id, item.ext, item.direct), item.title)
    return
  end if

  channel = findById(m.live, contentId)
  if channel <> invalid
    m.deepLink = invalid
    openPlayer(liveCandidates(m.creds, channel.id, channel.direct), channel.title)
    return
  end if

  series = findById(m.series, contentId)
  if series <> invalid
    if m.episodeToPlay <> "" then m.episodeToPlay = ""
    m.deepLinkSeries = contentId
    showDetail(series)
    ' onSeriesInfo pega o deep link e toca o episódio pedido (ou o primeiro)
    return
  end if

  ' Não achou: se o catálogo ainda está carregando, espera terminar e
  ' tenta de novo; se já carregou, segue a regra da Roku (tela inicial).
  if m.mode <> "loading" then m.deepLink = invalid
end sub

' Chamado no fim da abertura, quando o catálogo já está disponível.
sub finishDeepLink()
  if m.deepLink = invalid then return
  resolveDeepLink()
  if m.deepLink <> invalid then showHome()
end sub

' ------------------------------------------------------------------
' Blocos de construção da interface
' ------------------------------------------------------------------

sub clearUi()
  count = m.ui.getChildCount()
  while count > 0
    m.ui.removeChild(m.ui.getChild(0))
    count = m.ui.getChildCount()
  end while
  m.list = invalid
  m.rowList = invalid
end sub

sub addBackground()
  bg = CreateObject("roSGNode", "Rectangle")
  bg.width = 1280
  bg.height = 720
  bg.color = "0x0A0A12FF"
  m.ui.appendChild(bg)
end sub

function fontOf(size as Integer, bold as Boolean) as Object
  f = CreateObject("roSGNode", "Font")
  if bold
    f.uri = "font:MediumBoldSystemFont"
  else
    f.uri = "font:MediumSystemFont"
  end if
  f.size = size
  return f
end function

function addLabel(text as String, x as Integer, y as Integer, w as Integer, h as Integer, size as Integer, color as String, bold as Boolean) as Object
  node = CreateObject("roSGNode", "Label")
  node.translation = [x, y]
  node.width = w
  node.height = h
  node.text = text
  node.color = color
  node.font = fontOf(size, bold)
  m.ui.appendChild(node)
  return node
end function

function addButton(text as String, x as Integer, y as Integer, w as Integer) as Object
  node = CreateObject("roSGNode", "Button")
  node.text = text
  node.textFont = fontOf(22, false)
  node.minWidth = w
  node.maxWidth = w
  node.translation = [x, y]
  m.ui.appendChild(node)
  return node
end function

' ------------------------------------------------------------------
' Telas
' ------------------------------------------------------------------

sub showSetup()
  m.mode = "setup"
  m.view = "setup"
  clearUi()
  addBackground()

  addLabel("NOX", 60, 56, 300, 56, 40, "0x8C6CFFFF", true)
  addLabel("Nox Player para Roku", 60, 122, 700, 36, 26, "0xFFFFFFFF", true)
  desc = addLabel("Cole a URL da sua playlist (Xtream / M3U). A URL fica salva nesta TV e so e lida pelo seu provedor quando voce pedir.", 60, 168, 1060, 60, 18, "0x8E87A8FF", false)
  desc.wrap = true

  ' O nó TextBox não existe no SceneGraph. A entrada de texto usa o
  ' StandardKeyboardDialog (o mesmo do teclado de busca), que abre o teclado
  ' virtual da TV e devolve o texto digitado.
  if m.savedUrl <> ""
    addLabel("URL salva nesta TV:", 60, 250, 1060, 26, 16, "0x8E87A8FF", false)
    saved = addLabel(m.savedUrl, 60, 282, 1060, 54, 18, "0xFFFFFFFF", false)
    saved.wrap = true
  else
    addLabel("Nenhuma URL salva nesta TV ainda.", 60, 260, 1060, 30, 18, "0x8E87A8FF", false)
  end if

  connectBtn = addButton("Conectar", 60, 350, 220)
  connectBtn.observeField("buttonSelected", "onConnect")

  clearBtn = addButton("Limpar", 300, 350, 160)
  clearBtn.observeField("buttonSelected", "onClearPlaylist")

  m.statusText = addLabel("", 60, 420, 1060, 80, 18, "0xF0A0A0FF", false)
  m.statusText.wrap = true

  addLabel("Exemplo de URL aceita: http://servidor:8080/get.php?username=USUARIO&password=SENHA&type=m3u_plus", 60, 640, 1060, 24, 14, "0x6C6690FF", false)

  connectBtn.setFocus(true)
end sub

sub showLoading(text as String)
  m.mode = "loading"
  m.view = "loading"
  clearUi()
  addBackground()
  addLabel("NOX", 60, 56, 300, 56, 40, "0x8C6CFFFF", true)
  m.loadingText = addLabel(text, 60, 300, 1060, 80, 26, "0xFFFFFFFF", false)
  m.loadingText.wrap = true
  addLabel("Isso pode levar alguns segundos em playlists grandes.", 60, 380, 1060, 24, 14, "0x6C6690FF", false)
  cancel = addButton("Cancelar", 60, 560, 180)
  cancel.observeField("buttonSelected", "onEditPlaylist")
  cancel.setFocus(true)
end sub

sub updateLoading(text as String)
  if m.mode <> "loading" then return
  if m.loadingText = invalid then return
  m.loadingText.text = text
end sub

sub fail(text as String)
  showErrorScreen("Nao foi possivel carregar", text)
end sub

sub showErrorScreen(title as String, text as String)
  m.mode = "error"
  m.view = "error"
  clearUi()
  addBackground()
  addLabel("NOX", 60, 56, 300, 56, 40, "0x8C6CFFFF", true)
  t = addLabel(title, 60, 150, 1100, 44, 30, "0xFFFFFFFF", true)
  body = addLabel(text, 60, 210, 1100, 200, 20, "0xCFC8E6FF", false)
  body.wrap = true
  retry = addButton("Tentar de novo", 60, 560, 220)
  retry.observeField("buttonSelected", "onRetry")
  edit = addButton("Trocar playlist", 60, 620, 220)
  edit.observeField("buttonSelected", "onEditPlaylist")
  retry.setFocus(true)
end sub

sub showEmpty()
  m.mode = "error"
  m.view = "error"
  clearUi()
  addBackground()
  addLabel("NOX", 60, 56, 300, 56, 40, "0x8C6CFFFF", true)
  body = addLabel("Nenhum conteudo encontrado nesta playlist. Confirme a URL ou teste outro provedor.", 60, 160, 1100, 80, 24, "0xCFC8E6FF", false)
  body.wrap = true
  retry = addButton("Tentar de novo", 60, 300, 220)
  retry.observeField("buttonSelected", "onRetry")
  edit = addButton("Trocar playlist", 60, 380, 220)
  edit.observeField("buttonSelected", "onEditPlaylist")
  retry.setFocus(true)
end sub

' ------------------------------------------------------------------
' Ações dos botões da tela de configuração
' ------------------------------------------------------------------

sub onConnect()
  ' Abre o teclado da TV para digitar a URL da playlist.
  dialog = CreateObject("roSGNode", "StandardKeyboardDialog")
  dialog.title = "URL da playlist (Xtream)"
  dialog.text = m.savedUrl
  dialog.buttons = ["Conectar", "Cancelar"]
  dialog.observeField("buttonSelected", "onUrlDialogButton")
  m.urlDialog = dialog
  scene = m.top.getScene()
  if scene <> invalid then scene.dialog = dialog
end sub

sub onUrlDialogButton()
  dialog = m.urlDialog
  if dialog = invalid then return
  idx = 1
  value = dialog.buttonSelected
  if value <> invalid then idx = value
  url = toStr(dialog.text).Trim()
  m.urlDialog = invalid
  dialog.close = true
  if idx = 0 and url <> "" then connect(url)
end sub

sub onClearPlaylist()
  sec = CreateObject("roRegistrySection", "noxPlayer")
  sec.Delete("playlist")
  sec.Flush()
  m.savedUrl = ""
  if m.statusText <> invalid then m.statusText.text = "URL removida desta TV."
  showSetup()
end sub

sub onRetry()
  connect(m.savedUrl)
end sub

sub onEditPlaylist()
  showSetup()
end sub

sub onBackHome()
  showHome()
end sub

' ------------------------------------------------------------------
' Conexão com o provedor: a rede é sempre a do usuário
' ------------------------------------------------------------------

sub connect(url as String)
  value = url.Trim()
  if value = ""
    if m.statusText <> invalid then m.statusText.text = "Cole a URL da playlist."
    return
  end if

  creds = playlistCreds(value)
  if creds = invalid
    if m.statusText <> invalid then m.statusText.text = "URL invalida: ela precisa conter username= e password=."
    return
  end if

  m.creds = creds
  m.savedUrl = value
  saveUrl(value)

  m.live = []
  m.movies = []
  m.series = []
  m.episodes = []
  m.catLive = {}
  m.catVod = {}
  m.catSeries = {}

  showLoading("Verificando a conta...")
  enqueue("auth", apiUrl(creds, ""))
end sub

sub enqueue(tag as String, url as String)
  m.queue.Push({ tag: tag, url: url })
  pump()
end sub

sub pump()
  if m.running then return
  if m.queue.Count() = 0
    if m.mode = "loading" then finishLoading()
    return
  end if
  req = m.queue[0]
  m.queue.Delete(0)
  m.current = req
  m.running = true
  m.task.url = req.url
  m.task.control = "RUN"
end sub

sub onTaskResult()
  m.running = false
  res = m.task.result
  req = m.current
  m.current = invalid
  if req <> invalid and res <> invalid then dispatch(req.tag, res)
  pump()
end sub

sub dispatch(tag as String, res as Object)
  if tag = "auth"
    onAuth(res)
  else if tag = "catLive"
    if res.ok then m.catLive = mapCategories(res.json)
  else if tag = "catVod"
    if res.ok then m.catVod = mapCategories(res.json)
  else if tag = "catSeries"
    if res.ok then m.catSeries = mapCategories(res.json)
  else if tag = "live"
    if res.ok
      m.live = normalizeStreams(res.json, "live", m.catLive)
      updateLoading("Canais ao vivo: " + numStr(m.live.Count()))
    else
      m.queue = []
      fail(res.error)
    end if
  else if tag = "vod"
    if res.ok
      m.movies = normalizeStreams(res.json, "movie", m.catVod)
      updateLoading("Filmes: " + numStr(m.movies.Count()))
    end if
  else if tag = "seriesList"
    if res.ok
      m.series = normalizeSeries(res.json, m.catSeries)
      updateLoading("Series: " + numStr(m.series.Count()))
    end if
  else if tag = "vodInfo"
    onVodInfo(res)
  else if tag = "seriesInfo"
    onSeriesInfo(res)
  end if
end sub

sub onAuth(res as Object)
  if not res.ok
    fail(res.error)
    return
  end if

  json = res.json
  if json = invalid
    fail("O servidor nao respondeu como Xtream. Confirme a URL da playlist.")
    return
  end if

  info = json.user_info
  if info = invalid
    fail("O servidor nao respondeu como Xtream. Confirme a URL da playlist.")
    return
  end if

  status = toStr(info.status)
  if toInt(info.auth) <> 1 and toInt(info.auth) <> 2
    reason = "Usuario ou senha recusados pelo servidor."
    if status <> "" then reason = reason + " (" + status + ")"
    fail(reason)
    return
  end if

  showLoading("Baixando categorias e conteudo...")

  enqueue("catLive", apiUrl(m.creds, "action=get_live_categories"))
  enqueue("catVod", apiUrl(m.creds, "action=get_vod_categories"))
  enqueue("catSeries", apiUrl(m.creds, "action=get_series_categories"))
  enqueue("live", apiUrl(m.creds, "action=get_live_streams"))
  enqueue("vod", apiUrl(m.creds, "action=get_vod_streams"))
  enqueue("seriesList", apiUrl(m.creds, "action=get_series"))
end sub

sub finishLoading()
  if m.deepLink <> invalid then finishDeepLink()
  if m.mode = "player" then return
  if m.live.Count() > 0 or m.movies.Count() > 0 or m.series.Count() > 0
    showHome()
    return
  end if
  showEmpty()
end sub

' ------------------------------------------------------------------
' Início e resultados de busca
' ------------------------------------------------------------------

sub addHeader(subtitle as String)
  addLabel("NOX", 48, 26, 200, 40, 30, "0x8C6CFFFF", true)
  addLabel(subtitle, 48, 74, 700, 26, 16, "0x8E87A8FF", false)

  searchBtn = addButton("Buscar", 950, 28, 120)
  searchBtn.observeField("buttonSelected", "onOpenSearch")

  playlistBtn = addButton("Playlist", 1090, 28, 120)
  playlistBtn.observeField("buttonSelected", "onEditPlaylist")
end sub

sub showHome()
  m.mode = "home"
  m.view = "home"
  m.searchTerm = ""
  clearUi()
  addBackground()
  addHeader("Ao Vivo: " + numStr(m.live.Count()) + "   Filmes: " + numStr(m.movies.Count()) + "   Series: " + numStr(m.series.Count()))

  content = CreateObject("roSGNode", "ContentNode")
  if m.live.Count() > 0 then content.appendChild(buildRow("Ao Vivo", m.live, 1000))
  if m.movies.Count() > 0 then content.appendChild(buildRow("Filmes", m.movies, 1000))
  if m.series.Count() > 0 then content.appendChild(buildRow("Series", m.series, 1000))

  if content.getChildCount() = 0
    m.mode = "error"
    addLabel("Nada para mostrar nesta playlist.", 48, 200, 1100, 40, 24, "0xCFC8E6FF", false)
    retry = addButton("Tentar de novo", 48, 260, 220)
    retry.observeField("buttonSelected", "onRetry")
    edit = addButton("Trocar playlist", 48, 340, 220)
    edit.observeField("buttonSelected", "onEditPlaylist")
    retry.setFocus(true)
    return
  end if

  mountRowList(content)
end sub

function buildRow(title as String, items as Object, limit as Integer) as Object
  row = CreateObject("roSGNode", "ContentNode")
  row.title = title
  count = 0
  for each data in items
    if count >= limit then exit for
    child = CreateObject("roSGNode", "ContentNode")
    poster = data.poster
    child.title = data.title
    child.HDPosterUrl = poster
    child.SDPosterUrl = poster
    child.AddFields({
      noxKind: data.kind,
      noxId: data.id,
      noxTitle: data.title,
      noxPoster: poster,
      noxExt: data.ext,
      noxCat: data.cat,
      noxRating: data.rating,
      noxDirect: data.direct
    })
    row.appendChild(child)
    count = count + 1
  end for
  return row
end function

sub mountRowList(content as Object)
  list = CreateObject("roSGNode", "RowList")
  list.translation = [24, 126]
  list.width = 1232
  list.height = 560
  list.itemComponentName = "PosterItem"
  list.rowItemSize = [[200, 350]]
  list.rowHeights = [390.0]
  list.rowItemSpacing = [[20, 0]]
  list.showRowLabel = [true]
  list.content = content
  list.observeField("itemSelected", "onItemSelected")
  m.ui.appendChild(list)
  m.list = list
  list.setFocus(true)
end sub

sub onItemSelected()
  list = m.list
  if list = invalid then return
  sel = list.rowItemSelected
  if sel = invalid then return
  if sel.Count() < 2 then return
  row = list.content.getChild(sel[0])
  if row = invalid then return
  node = row.getChild(sel[1])
  if node = invalid then return
  openNode(node)
end sub

sub openNode(node as Object)
  kind = toStr(node["noxKind"])
  item = {
    kind: kind,
    id: toStr(node["noxId"]),
    title: toStr(node["noxTitle"]),
    poster: toStr(node["noxPoster"]),
    ext: toStr(node["noxExt"]),
    cat: toStr(node["noxCat"]),
    rating: toStr(node["noxRating"]),
    direct: toStr(node["noxDirect"])
  }
  if item.title = "" then item.title = toStr(node.title)
  if kind = "movie" or kind = "series"
    showDetail(item)
  else
    urls = liveCandidates(m.creds, item.id, item.direct)
    openPlayer(urls, item.title)
  end if
end sub

sub runSearch(term as String)
  needle = LCase(term)
  live = []
  movies = []
  series = []
  for each item in m.live
    if Instr(1, LCase(item.title), needle) > 0 then live.Push(item)
  end for
  for each item in m.movies
    if Instr(1, LCase(item.title), needle) > 0 then movies.Push(item)
  end for
  for each item in m.series
    if Instr(1, LCase(item.title), needle) > 0 then series.Push(item)
  end for

  m.searchTerm = term
  m.mode = "results"
  m.view = "results"
  clearUi()
  addBackground()
  total = live.Count() + movies.Count() + series.Count()
  addHeader("Busca: " + term + "   (" + numStr(total) + " encontrados)")

  content = CreateObject("roSGNode", "ContentNode")
  if live.Count() > 0 then content.appendChild(buildRow("Canais", live, 300))
  if movies.Count() > 0 then content.appendChild(buildRow("Filmes", movies, 300))
  if series.Count() > 0 then content.appendChild(buildRow("Series", series, 300))

  if content.getChildCount() = 0
    msg = addLabel("Nada encontrado para " + term + ".", 48, 220, 1100, 40, 24, "0xCFC8E6FF", false)
    msg.wrap = true
    back = addButton("Voltar", 48, 280, 180)
    back.observeField("buttonSelected", "onBackHome")
    back.setFocus(true)
    return
  end if

  mountRowList(content)
end sub

sub onOpenSearch()
  ' StandardKeyboardDialog: o Voice Keyboard da Roku exige este nó para
  ' entrada de texto (o KeyboardDialog comum não é válido para PIN/email).
  dialog = CreateObject("roSGNode", "StandardKeyboardDialog")
  dialog.title = "Buscar filmes, series e canais"
  dialog.text = ""
  dialog.buttons = ["Buscar", "Cancelar"]
  dialog.observeField("buttonSelected", "onSearchButton")
  m.searchDialog = dialog
  scene = m.top.getScene()
  if scene <> invalid then scene.dialog = dialog
end sub

sub onSearchButton()
  dialog = m.searchDialog
  if dialog = invalid then return
  idx = 1
  value = dialog.buttonSelected
  if value <> invalid then idx = value
  term = toStr(dialog.text)
  m.searchDialog = invalid
  dialog.close = true

  term = term.Trim()
  if idx = 0 and term <> ""
    runSearch(term)
  else if m.list <> invalid
    m.list.setFocus(true)
  end if
end sub

' ------------------------------------------------------------------
' Detalhe: filme ou série
' ------------------------------------------------------------------

sub showDetail(item as Object)
  m.mode = "detail"
  m.view = "detail"
  m.detailItem = item
  m.episodes = []
  m.episodeHint = invalid
  m.episodeList = invalid
  m.backdrop = invalid
  clearUi()
  addBackground()

  if item.poster <> ""
    backdrop = CreateObject("roSGNode", "Poster")
    backdrop.translation = [840, 60]
    backdrop.width = 400
    backdrop.height = 600
    backdrop.loadDisplayMode = "scaleToFit"
    backdrop.uri = item.poster
    m.ui.appendChild(backdrop)
    m.backdrop = backdrop
  end if

  backBtn = addButton("Voltar", 60, 620, 160)
  backBtn.observeField("buttonSelected", "onBackHome")
  m.backButton = backBtn

  title = addLabel(item.title, 60, 66, 740, 96, 34, "0xFFFFFFFF", true)
  title.wrap = true
  title.maxLines = 2

  meta = addLabel(metaOf(item), 60, 172, 740, 30, 20, "0x9D7BFFFF", false)
  m.metaLabel = meta

  m.plotLabel = addLabel("Carregando informacoes...", 60, 212, 740, 190, 20, "0xCFC8E6FF", false)
  m.plotLabel.wrap = true

  if item.kind = "series"
    m.episodeHint = addLabel("Carregando episodios...", 60, 420, 740, 30, 20, "0x8E87A8FF", false)
    enqueue("seriesInfo", apiUrl(m.creds, "action=get_series_info&series_id=" + item.id))
  else
    playBtn = addButton("Assistir", 60, 430, 240)
    playBtn.observeField("buttonSelected", "onPlayDetail")
    playBtn.setFocus(true)
    enqueue("vodInfo", apiUrl(m.creds, "action=get_vod_info&vod_id=" + item.id))
  end if
end sub

function metaOf(item as Object) as String
  parts = []
  if item.kind = "live" then parts.Push("Ao Vivo")
  if item.rating <> "" then parts.Push("Nota " + item.rating)
  if item.cat <> "" then parts.Push(item.cat)
  return joinParts(parts)
end function

sub onVodInfo(res as Object)
  if m.mode <> "detail" then return
  item = m.detailItem
  if item = invalid then return
  json = res.json
  if json = invalid then return

  info = json.info
  if info <> invalid
    plot = firstOf(info.plot, "")
    if plot = "" then plot = firstOf(info.description, "")
    if plot = "" then plot = "Sem sinopse para este titulo."
    m.plotLabel.text = plot

    parts = []
    if toStr(info.releasedate) <> "" then parts.Push(Left(toStr(info.releasedate), 4))
    if toStr(info.genre) <> "" then parts.Push(toStr(info.genre))
    if toStr(info.duration) <> "" then parts.Push(toStr(info.duration))
    if cleanRating(info.rating) <> "" then parts.Push("Nota " + cleanRating(info.rating))
    if item.cat <> "" then parts.Push(item.cat)
    m.metaLabel.text = joinParts(parts)

    poster = toStr(info.movie_image)
    if poster <> ""
      m.detailItem.poster = poster
      if m.backdrop <> invalid then m.backdrop.uri = poster
    end if
  end if

  data = json.movie_data
  if data <> invalid
    m.detailItem.ext = firstOf(data.container_extension, item.ext)
  end if
end sub

sub onSeriesInfo(res as Object)
  if m.mode <> "detail" then return
  item = m.detailItem
  if item = invalid then return
  json = res.json
  if json = invalid then return

  info = json.info
  if info <> invalid
    plot = firstOf(info.plot, "")
    if plot = "" then plot = firstOf(info.description, "")
    if plot = "" then plot = "Sem sinopse para esta serie."
    m.plotLabel.text = plot

    parts = []
    if toStr(info.releasedate) <> "" then parts.Push(Left(toStr(info.releasedate), 4))
    if toStr(info.genre) <> "" then parts.Push(toStr(info.genre))
    if cleanRating(info.rating) <> "" then parts.Push("Nota " + cleanRating(info.rating))
    if item.cat <> "" then parts.Push(item.cat)
    m.metaLabel.text = joinParts(parts)
  end if

  eps = []
  episodes = json.episodes
  if episodes <> invalid
    for each season in episodes.Keys()
      for each ep in safeArray(episodes[season])
        if type(ep) = "roAssociativeArray"
          title = firstOf(ep.title, "")
          if title = "" then title = "Episodio " + toStr(ep.episode_num)
          eps.Push({
            id: toStr(ep.id),
            title: title,
            season: toInt(ep.season),
            number: toInt(ep.episode_num),
            ext: firstOf(ep.container_extension, "mp4")
          })
        end if
      end for
    end for
  end if
  sortEpisodes(eps)
  m.episodes = eps

  if m.episodeHint <> invalid
    m.ui.removeChild(m.episodeHint)
    m.episodeHint = invalid
  end if

  ' Deep link de série/episodio: toca direto o item pedido (ou o primeiro)
  if m.deepLink <> invalid and m.creds <> invalid
    ep = invalid
    want = dlValue(m.deepLink, "contentId")
    ep = findById(eps, want)
    if ep = invalid and m.deepLinkSeries <> "" then ep = eps[0]
    if ep = invalid then ep = eps[0]
    if ep <> invalid
      m.deepLink = invalid
      m.deepLinkSeries = ""
      openPlayer(seriesCandidates(m.creds, toStr(ep.id), firstOf(ep.ext, "mp4")), item.title)
      return
    end if
  end if

  if eps.Count() = 0
    addLabel("Nenhum episodio encontrado nesta serie.", 60, 430, 740, 30, 20, "0xCFC8E6FF", false)
    m.backButton.setFocus(true)
    return
  end if

  content = CreateObject("roSGNode", "ContentNode")
  for each ep in eps
    child = content.createChild("ContentNode")
    child.title = "T" + numStr(ep.season) + "E" + numStr(ep.number) + "  " + ep.title
    child.AddFields({ epId: ep.id, epExt: ep.ext })
  end for

  list = CreateObject("roSGNode", "LabelList")
  list.translation = [60, 420]
  list.width = 740
  list.height = 190
  list.numRows = 4
  list.itemSize = [740, 40]
  list.itemSpacing = [0, 8]
  list.drawFocusFeedback = true
  list.content = content
  list.observeField("itemSelected", "onEpisodeSelected")
  m.ui.appendChild(list)
  m.episodeList = list
  list.setFocus(true)
end sub

sub onEpisodeSelected()
  list = m.episodeList
  if list = invalid then return
  node = list.content.getChild(list.itemSelected)
  if node = invalid then return
  item = m.detailItem
  if item = invalid then return
  urls = seriesCandidates(m.creds, toStr(node["epId"]), toStr(node["epExt"]))
  openPlayer(urls, item.title)
end sub

sub onPlayDetail()
  item = m.detailItem
  if item = invalid then return
  urls = movieCandidates(m.creds, item.id, item.ext, item.direct)
  openPlayer(urls, item.title)
end sub

' ------------------------------------------------------------------
' Player
' ------------------------------------------------------------------

sub openPlayer(urls as Object, title as String)
  if m.mode = "player" then return
  m.savedView = m.view
  m.mode = "player"
  player = CreateObject("roSGNode", "PlayerView")
  m.ui.appendChild(player)
  player.observeField("closed", "onPlayerClosed")
  player.candidates = urls
  player.title = title
  m.player = player
  player.setFocus(true)
end sub

sub onPlayerClosed()
  closePlayer()
end sub

sub closePlayer()
  if m.mode <> "player" then return
  m.mode = "returning"
  player = m.player
  m.player = invalid
  if player <> invalid then m.ui.removeChild(player)
  if m.savedView = "detail" and m.detailItem <> invalid
    showDetail(m.detailItem)
  else if m.savedView = "results"
    runSearch(m.searchTerm)
  else
    showHome()
  end if
end sub

' ------------------------------------------------------------------
' Teclado
' ------------------------------------------------------------------

function onKeyEvent(key as String, press as Boolean) as Boolean
  if key <> "back" then return false
  if not press then return false
  if m.mode = "detail" then
    showHome()
    return true
  end if
  if m.mode = "results" then
    showHome()
    return true
  end if
  if m.mode = "player" then
    closePlayer()
    return true
  end if
  return false
end function

' ------------------------------------------------------------------
' Preferências do aparelho
' ------------------------------------------------------------------

function readSavedUrl() as String
  sec = CreateObject("roRegistrySection", "noxPlayer")
  if sec.Exists("playlist")
    value = sec.Read("playlist")
    if value <> invalid then return toStr(value)
  end if
  return ""
end function

sub saveUrl(url as String)
  sec = CreateObject("roRegistrySection", "noxPlayer")
  sec.Write("playlist", url)
  sec.Flush()
end sub