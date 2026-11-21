' ==================================================================
' Nox Player - tela principal
' Layout: barra superior, menu lateral (LabelList) e grade de capas
' (RowList com o componente PosterItem).
'
' Foco: TODOS os controles que recebem o controle remoto sao nos
' nativos de lista/grupo de botoes (LabelList, RowList, ButtonGroup).
' Nos criados com CreateObject/Group nao recebem foco de forma
' confiavel no Roku, por isso nao sao usados como controle.
' ==================================================================

sub init()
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
  m.results = []
  m.catLive = {}
  m.catVod = {}
  m.catSeries = {}

  m.section = "live"
  m.searchTerm = ""
  m.detailItem = invalid
  m.savedSection = "live"
  m.savedView = "home"

  m.rail = invalid
  m.grid = invalid
  m.buttons = invalid
  m.player = invalid
  m.episodeList = invalid
  m.statusText = invalid
  m.headerTitle = invalid
  m.headerSub = invalid
  m.plotLabel = invalid
  m.metaLabel = invalid
  m.backdrop = invalid
  m.loadingText = invalid
  m.debug = invalid

  m.deepLink = invalid
  m.deepLinkAuto = false
  m.deepLinkSeries = ""
  m.episodeToPlay = ""

  startDebugTimer()
  showSetup()

  if m.savedUrl <> "" then connect(m.savedUrl)
end sub

' ------------------------------------------------------------------
' Cores (formato do Roku: 0xRRGGBBAA)
' ------------------------------------------------------------------

function cBg() as String
  return "0x0B0915FF"
end function

function cPanel() as String
  return "0x120E22FF"
end function

function cAccent() as String
  return "0x8C6CFFFF"
end function

function cText() as String
  return "0xFFFFFFFF"
end function

function cSoft() as String
  return "0xCFC8E6FF"
end function

function cMuted() as String
  return "0x8E87A8FF"
end function

function cFaint() as String
  return "0x4E4870FF"
end function

' ------------------------------------------------------------------
' Diagnostico de foco (linha discreta no rodape; util para suporte)
' ------------------------------------------------------------------

sub startDebugTimer()
  timer = CreateObject("roSGNode", "Timer")
  timer.duration = 1
  timer.repeat = true
  timer.observeField("fire", "onDebugTick")
  m.top.appendChild(timer)
  timer.control = "start"
end sub

sub onDebugTick()
  if m.debug = invalid
    label = CreateObject("roSGNode", "Label")
    label.translation = [856, 700]
    label.width = 410
    label.height = 18
    label.horizAlign = "right"
    label.color = cFaint()
    label.font = fontOf(12, false)
    m.top.appendChild(label)
    m.debug = label
  end if
  m.debug.text = focusPath()
end sub

function focusPath() as String
  scene = m.top.getScene()
  if scene = invalid then return ""
  node = scene
  out = ""
  guard = 0
  while guard < 10
    kid = node.focusedChild
    if kid = invalid then exit while
    node = kid
    if node.id <> "" then out = out + node.id + " > "
    guard = guard + 1
  end while
  if out = "" then return "foco: -"
  return "foco: " + out
end function

' Verdadeiro quando o no (ou um filho dele) esta com o foco.
function focusIn(node as Object) as Boolean
  if node = invalid then return false
  if node.hasFocus() then return true
  if node.focusedChild <> invalid then return true
  return false
end function

' Chamado pelo main.brs depois de screen.Show(): foco definido durante o
' init dos componentes se perde quando a cena e exibida.
sub focusDefault()
  if m.mode = "player"
    if m.player <> invalid then m.player.setFocus(true)
    return
  end if

  if m.mode = "detail"
    if m.episodeList <> invalid
      m.episodeList.setFocus(true)
    else if m.buttons <> invalid
      m.buttons.setFocus(true)
    end if
    return
  end if

  if m.mode = "home" or m.mode = "results"
    if m.rail <> invalid then m.rail.setFocus(true)
    return
  end if

  if m.buttons <> invalid then m.buttons.setFocus(true)
end sub

' ------------------------------------------------------------------
' Blocos de interface
' ------------------------------------------------------------------

sub clearUi()
  if m.ui = invalid then return
  count = m.ui.getChildCount()
  while count > 0
    m.ui.removeChild(m.ui.getChild(0))
    count = m.ui.getChildCount()
  end while

  m.rail = invalid
  m.grid = invalid
  m.buttons = invalid
  m.episodeList = invalid
  m.statusText = invalid
  m.headerTitle = invalid
  m.headerSub = invalid
  m.plotLabel = invalid
  m.metaLabel = invalid
  m.backdrop = invalid
  m.loadingText = invalid
end sub

sub addBackground()
  addRect(0, 0, 1280, 720, cBg())
end sub

function addRect(x as Integer, y as Integer, w as Integer, h as Integer, color as String) as Object
  node = CreateObject("roSGNode", "Rectangle")
  node.translation = [x, y]
  node.width = w
  node.height = h
  node.color = color
  m.ui.appendChild(node)
  return node
end function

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

' Grupo de botoes horizontal: recebe foco e navega com esquerda/direita.
function addButtonGroup(x as Integer, y as Integer, texts as Object) as Object
  group = CreateObject("roSGNode", "ButtonGroup")
  group.translation = [x, y]
  group.buttons = texts

  count = group.getChildCount()
  for i = 0 to count - 1
    button = group.getChild(i)
    button.textFont = fontOf(20, true)
  end for

  m.ui.appendChild(group)
  return group
end function

' ------------------------------------------------------------------
' Tela de configuracao
' ------------------------------------------------------------------

sub showSetup()
  m.mode = "setup"
  m.view = "setup"
  clearUi()
  addBackground()
  addRect(0, 0, 8, 720, cAccent())

  addLabel("NOX", 80, 64, 320, 56, 42, cAccent(), true)
  addLabel("Seu provedor, na sua TV", 80, 126, 900, 36, 26, cText(), true)

  body = addLabel("Digite a URL da sua lista (Xtream). Ela fica salva apenas nesta TV e e usada somente para pedir o catalogo ao seu provedor.", 80, 176, 1060, 56, 18, cSoft(), false)
  body.wrap = true

  addLabel("URL ATUAL", 80, 258, 400, 22, 14, cFaint(), true)
  if m.savedUrl <> ""
    saved = addLabel(m.savedUrl, 80, 286, 1100, 48, 18, cText(), false)
    saved.wrap = true
  else
    addLabel("Nenhuma URL salva ainda.", 80, 286, 1100, 30, 18, cMuted(), false)
  end if

  m.buttons = addButtonGroup(80, 368, ["Conectar", "Limpar"])
  m.buttons.observeField("buttonSelected", "onSetupButton")

  m.statusText = addLabel("", 80, 452, 1120, 100, 17, "0xF3A6A6FF", false)
  m.statusText.wrap = true

  addLabel("Exemplo: http://servidor:8080/get.php?username=USUARIO&password=SENHA&type=m3u_plus", 80, 650, 1120, 24, 13, cFaint(), false)

  m.buttons.setFocus(true)
end sub

sub onSetupButton()
  idx = m.buttons.buttonSelected
  if idx = 0 then onConnect()
  if idx = 1 then onClearPlaylist()
end sub

sub onConnect()
  dialog = CreateObject("roSGNode", "StandardKeyboardDialog")
  dialog.title = "URL da lista (Xtream)"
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
  scene = m.top.getScene()
  if scene <> invalid then scene.dialog = invalid
  if idx = 0 and url <> ""
    connect(url)
  else if m.buttons <> invalid
    m.buttons.setFocus(true)
  end if
end sub

sub onClearPlaylist()
  sec = CreateObject("roRegistrySection", "noxPlayer")
  sec.Delete("playlist")
  sec.Flush()
  m.savedUrl = ""
  m.creds = invalid
  m.live = []
  m.movies = []
  m.series = []
  showSetup()
  if m.statusText <> invalid then m.statusText.text = "URL removida desta TV."
end sub

sub onRetry()
  connect(m.savedUrl)
end sub

sub onEditPlaylist()
  showSetup()
end sub

sub onCancelLoading()
  m.queue = []
  m.current = invalid
  m.running = false
  showSetup()
  if m.statusText <> invalid then m.statusText.text = "Carregamento cancelado."
end sub

' ------------------------------------------------------------------
' Carregando / erro
' ------------------------------------------------------------------

sub showLoading(text as String)
  m.mode = "loading"
  m.view = "loading"
  clearUi()
  addBackground()
  addRect(0, 0, 8, 720, cAccent())

  addLabel("NOX", 80, 64, 320, 56, 42, cAccent(), true)
  m.loadingText = addLabel(text, 80, 300, 1100, 80, 26, cText(), false)
  m.loadingText.wrap = true
  addLabel("Playlists grandes levam alguns segundos. O catalogo e lido por categoria.", 80, 388, 1100, 26, 15, cMuted(), false)

  m.buttons = addButtonGroup(80, 460, ["Cancelar"])
  m.buttons.observeField("buttonSelected", "onCancelLoadButton")
  m.buttons.setFocus(true)
end sub

sub onCancelLoadButton()
  onCancelLoading()
end sub

sub updateLoading(text as String)
  if m.mode <> "loading" then return
  if m.loadingText = invalid then return
  m.loadingText.text = text
end sub

sub fail(text as String)
  m.queue = []
  showErrorScreen("Nao foi possivel carregar", text)
end sub

sub showErrorScreen(title as String, text as String)
  m.mode = "error"
  m.view = "error"
  clearUi()
  addBackground()
  addRect(0, 0, 8, 720, "0xF3A6A6FF")

  addLabel("NOX", 80, 64, 320, 56, 42, cAccent(), true)
  addLabel(title, 80, 150, 1100, 44, 30, cText(), true)
  body = addLabel(text, 80, 210, 1120, 180, 20, cSoft(), false)
  body.wrap = true

  m.buttons = addButtonGroup(80, 430, ["Tentar de novo", "Trocar playlist"])
  m.buttons.observeField("buttonSelected", "onErrorButton")
  m.buttons.setFocus(true)
end sub

sub onErrorButton()
  idx = m.buttons.buttonSelected
  if idx = 0 then onRetry()
  if idx = 1 then onEditPlaylist()
end sub

sub showEmpty()
  showErrorScreen("Playlist vazia", "Nenhum conteudo encontrado nesta lista. Confirme a URL ou teste outro provedor.")
end sub

sub showAbout()
  m.mode = "about"
  m.view = "about"
  clearUi()
  addBackground()
  addRect(0, 0, 8, 720, cAccent())

  addLabel("NOX", 80, 64, 320, 56, 42, cAccent(), true)
  addLabel("Nox Player para Roku", 80, 126, 900, 36, 26, cText(), true)
  body = addLabel("Player IPTV para Roku. Voce informa a URL do seu provedor; o canal pede o catalogo e reproduz o video. Nada e pre-configurado e nenhum dado pessoal e enviado para nos.", 80, 178, 1120, 90, 18, cSoft(), false)
  body.wrap = true

  addLabel("Politica de privacidade", 80, 300, 400, 24, 14, cFaint(), true)
  addLabel("https://noxplayer-web.vercel.app/legal/privacy", 80, 326, 1120, 26, 16, cMuted(), false)
  addLabel("Termos de uso", 80, 366, 400, 24, 14, cFaint(), true)
  addLabel("https://noxplayer-web.vercel.app/legal/terms", 80, 392, 1120, 26, 16, cMuted(), false)
  addLabel("Saiba mais", 80, 432, 400, 24, 14, cFaint(), true)
  addLabel("https://noxplayer-web.vercel.app/legal/about", 80, 458, 1120, 26, 16, cMuted(), false)

  m.buttons = addButtonGroup(80, 530, ["Voltar"])
  m.buttons.observeField("buttonSelected", "onAboutButton")
  m.buttons.setFocus(true)
end sub

sub onAboutButton()
  if m.creds = invalid
    showSetup()
  else
    showHome()
  end if
end sub

' ------------------------------------------------------------------
' Conexao com o provedor (Xtream)
' ------------------------------------------------------------------

sub connect(url as String)
  value = url.Trim()
  if value = ""
    if m.statusText <> invalid then m.statusText.text = "Cole a URL da lista."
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
  m.queue = []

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
  if tag = "auth" or tag = "catLive" or tag = "catVod" or tag = "catSeries" or tag = "live" or tag = "vod" or tag = "seriesList"
    if m.mode <> "loading" then return
  end if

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
    fail("O servidor nao respondeu como Xtream. Confirme a URL da lista.")
    return
  end if

  info = json.user_info
  if info = invalid
    fail("O servidor nao respondeu como Xtream. Confirme a URL da lista.")
    return
  end if

  auth = toInt(info.auth)
  if auth <> 1 and auth <> 2
    reason = "Usuario ou senha recusados pelo servidor."
    status = toStr(info.status)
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
' Inicio (menu lateral + grade de capas)
' ------------------------------------------------------------------

sub showHome()
  m.mode = "home"
  m.view = "home"
  m.searchTerm = ""
  m.results = []
  clearUi()
  addBackground()
  buildChrome()
  refreshRows()
  if m.rail <> invalid then m.rail.setFocus(true)
end sub

sub buildChrome()
  addRect(0, 0, 1280, 92, cPanel())
  addRect(0, 91, 1280, 1, "0x241C3CFF")

  addLabel("NOX", 40, 24, 160, 44, 30, cAccent(), true)
  m.headerTitle = addLabel("Ao Vivo", 196, 20, 520, 34, 24, cText(), true)
  m.headerSub = addLabel("", 196, 52, 700, 24, 14, cMuted(), false)

  addLabel("◄ ► menu e conteudo   OK abrir   * menu   Back voltar", 720, 56, 520, 22, 13, cFaint(), false)
  m.headerHint = invalid

  rail = CreateObject("roSGNode", "LabelList")
  rail.translation = [16, 114]
  rail.width = 224
  rail.height = 520
  rail.itemSize = [224, 50]
  rail.itemSpacing = [0, 6]
  rail.numRows = 6
  rail.drawFocusFeedback = true
  rail.content = railContent()
  rail.observeField("itemSelected", "onRailSelected")
  m.ui.appendChild(rail)
  m.rail = rail

  addRect(240, 108, 1, 570, "0x1E1834FF")
end sub

function railContent() as Object
  content = CreateObject("roSGNode", "ContentNode")
  labels = ["Ao Vivo", "Filmes", "Series", "Buscar", "Playlist", "Sobre"]
  for each label in labels
    item = content.createChild("ContentNode")
    item.title = label
  end for
  return content
end function

sub onRailSelected()
  if m.rail = invalid then return
  idx = m.rail.itemSelected
  if idx = 0
    setSection("live")
  else if idx = 1
    setSection("movie")
  else if idx = 2
    setSection("series")
  else if idx = 3
    onOpenSearch()
  else if idx = 4
    showSetup()
  else if idx = 5
    showAbout()
  end if
end sub

sub setSection(section as String)
  m.section = section
  if m.headerTitle <> invalid
    if section = "live" then m.headerTitle.text = "Ao Vivo"
    if section = "movie" then m.headerTitle.text = "Filmes"
    if section = "series" then m.headerTitle.text = "Series"
  end if
  refreshRows()
  if m.grid <> invalid then m.grid.setFocus(true)
end sub

function itemsOfSection(section as String) as Object
  if section = "movie" then return m.movies
  if section = "series" then return m.series
  return m.live
end function

' Agrupa por categoria preservando a ordem do provedor; "Outros" vai
' para o fim. Limita itens por linha para a grade abrir rapido.
function groupByCategory(items as Object) as Object
  groups = []
  index = {}
  others = invalid
  count = 0

  for each item in items
    count = count + 1
    if count > 6000 then exit for

    name = item.cat
    if name = "" then name = "Outros"
    key = LCase(name)

    if index.DoesExist(key)
      group = index[key]
      if group.items.Count() < 40 then group.items.Push(item)
    else
      group = { name: name, items: [item] }
      index[key] = group
      if key = "outros"
        others = group
      else
        groups.Push(group)
      end if
    end if
  end for

  if others <> invalid then groups.Push(others)
  return groups
end function

function groupedRows() as Object
  if m.mode = "results"
    rows = []
    for each group in m.results
      if group.items.Count() > 0 then rows.Push(group)
    end for
    return rows
  end if
  return groupByCategory(itemsOfSection(m.section))
end function

sub refreshRows()
  if m.ui = invalid then return

  if m.grid <> invalid
    m.ui.removeChild(m.grid)
    m.grid = invalid
  end if

  rows = groupedRows()
  content = CreateObject("roSGNode", "ContentNode")
  shown = 0
  total = 0

  for each group in rows
    if shown >= 16 then exit for
    content.appendChild(buildRow(group.name, group.items, 40))
    total = total + group.items.Count()
    shown = shown + 1
  end for

  if m.headerSub <> invalid
    if content.getChildCount() = 0
      m.headerSub.text = "Nada nesta secao."
    else
      m.headerSub.text = numStr(total) + " titulos  -  " + numStr(content.getChildCount()) + " categorias"
    end if
  end if

  if content.getChildCount() = 0 then return

  list = CreateObject("roSGNode", "RowList")
  list.translation = [262, 112]
  list.width = 1006
  list.height = 578
  list.itemComponentName = "PosterItem"
  list.rowItemSize = [[180, 306]]
  list.rowHeights = [330.0]
  list.rowItemSpacing = [[14, 0]]
  list.showRowLabel = [true]
  list.content = content
  list.observeField("itemSelected", "onItemSelected")
  m.ui.appendChild(list)
  m.grid = list

  if m.mode = "results" then list.setFocus(true)
end sub

function buildRow(title as String, items as Object, limit as Integer) as Object
  row = CreateObject("roSGNode", "ContentNode")
  row.title = title
  count = 0
  for each data in items
    if count >= limit then exit for
    child = CreateObject("roSGNode", "ContentNode")
    child.title = data.title
    child.HDPosterUrl = data.poster
    child.SDPosterUrl = data.poster
    child.AddFields({
      noxKind: data.kind,
      noxId: data.id,
      noxTitle: data.title,
      noxPoster: data.poster,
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

sub onItemSelected()
  list = m.grid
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
    openPlayer(liveCandidates(m.creds, item.id, item.direct), item.title)
  end if
end sub

' ------------------------------------------------------------------
' Busca
' ------------------------------------------------------------------

sub onOpenSearch()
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
  term = toStr(dialog.text).Trim()
  m.searchDialog = invalid
  dialog.close = true
  scene = m.top.getScene()
  if scene <> invalid then scene.dialog = invalid

  if idx = 0 and term <> ""
    runSearch(term)
  else if m.rail <> invalid
    m.rail.setFocus(true)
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

  m.mode = "results"
  m.view = "results"
  m.searchTerm = term
  m.results = [
    { name: "Canais", items: live },
    { name: "Filmes", items: movies },
    { name: "Series", items: series }
  ]

  clearUi()
  addBackground()
  buildChrome()
  if m.headerTitle <> invalid then m.headerTitle.text = "Busca: " + term
  refreshRows()

  if m.grid <> invalid
    m.grid.setFocus(true)
  else if m.rail <> invalid
    m.rail.setFocus(true)
    if m.headerSub <> invalid then m.headerSub.text = "Nada encontrado para " + term + "."
  end if
end sub

' ------------------------------------------------------------------
' Detalhe (filme ou serie)
' ------------------------------------------------------------------

sub showDetail(item as Object)
  m.mode = "detail"
  m.view = "detail"
  m.detailItem = item
  m.episodes = []
  clearUi()
  addBackground()
  addRect(0, 0, 1280, 92, cPanel())

  addLabel("NOX", 40, 24, 160, 44, 30, cAccent(), true)
  addLabel("Voltar com Back", 196, 34, 500, 30, 16, cMuted(), false)

  if item.poster <> ""
    poster = CreateObject("roSGNode", "Poster")
    poster.translation = [900, 120]
    poster.width = 300
    poster.height = 450
    poster.loadDisplayMode = "scaleToFit"
    poster.uri = item.poster
    m.ui.appendChild(poster)
    m.backdrop = poster
  end if

  title = addLabel(item.title, 48, 118, 810, 96, 34, cText(), true)
  title.wrap = true
  title.maxLines = 2

  m.metaLabel = addLabel(metaOf(item), 48, 220, 810, 26, 17, cAccent(), false)
  m.plotLabel = addLabel("Carregando informacoes...", 48, 256, 820, 160, 18, cSoft(), false)
  m.plotLabel.wrap = true

  if item.kind = "series"
    m.buttons = addButtonGroup(48, 430, ["Voltar"])
    m.buttons.observeField("buttonSelected", "onDetailButton")

    list = CreateObject("roSGNode", "LabelList")
    list.translation = [48, 500]
    list.width = 820
    list.height = 180
    list.itemSize = [820, 38]
    list.itemSpacing = [0, 6]
    list.numRows = 4
    list.drawFocusFeedback = true
    list.content = emptyEpisodes()
    list.observeField("itemSelected", "onEpisodeSelected")
    m.ui.appendChild(list)
    m.episodeList = list

    if m.creds <> invalid then enqueue("seriesInfo", apiUrl(m.creds, "action=get_series_info&series_id=" + item.id))
    list.setFocus(true)
  else
    m.buttons = addButtonGroup(48, 430, ["Assistir", "Voltar"])
    m.buttons.observeField("buttonSelected", "onDetailButton")
    m.buttons.setFocus(true)
    if m.creds <> invalid then enqueue("vodInfo", apiUrl(m.creds, "action=get_vod_info&vod_id=" + item.id))
  end if
end sub

function emptyEpisodes() as Object
  content = CreateObject("roSGNode", "ContentNode")
  item = content.createChild("ContentNode")
  item.title = "Carregando episodios..."
  return content
end function

sub onDetailButton()
  idx = m.buttons.buttonSelected
  if m.detailItem = invalid then return

  if m.detailItem.kind = "series"
    showHome()
    return
  end if

  if idx = 0
    onPlayDetail()
  else if idx = 1
    showHome()
  end if
end sub

function metaOf(item as Object) as String
  parts = []
  if item.kind = "live" then parts.Push("Ao Vivo")
  if item.kind = "movie" then parts.Push("Filme")
  if item.kind = "series" then parts.Push("Serie")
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
    if m.plotLabel <> invalid then m.plotLabel.text = plot

    parts = []
    if toStr(info.releasedate) <> "" then parts.Push(Left(toStr(info.releasedate), 4))
    if toStr(info.genre) <> "" then parts.Push(toStr(info.genre))
    if toStr(info.duration) <> "" then parts.Push(toStr(info.duration))
    if cleanRating(info.rating) <> "" then parts.Push("Nota " + cleanRating(info.rating))
    if item.cat <> "" then parts.Push(item.cat)
    if m.metaLabel <> invalid then m.metaLabel.text = joinParts(parts)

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
    if m.plotLabel <> invalid then m.plotLabel.text = plot

    parts = []
    if toStr(info.releasedate) <> "" then parts.Push(Left(toStr(info.releasedate), 4))
    if toStr(info.genre) <> "" then parts.Push(toStr(info.genre))
    if cleanRating(info.rating) <> "" then parts.Push("Nota " + cleanRating(info.rating))
    if item.cat <> "" then parts.Push(item.cat)
    if m.metaLabel <> invalid then m.metaLabel.text = joinParts(parts)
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

  if m.episodeList = invalid then return
  if eps.Count() = 0
    if m.episodeList.content <> invalid
      content = emptyEpisodes()
      content.getChild(0).title = "Nenhum episodio encontrado."
      m.episodeList.content = content
    end if
    return
  end if

  content = CreateObject("roSGNode", "ContentNode")
  for each ep in eps
    child = content.createChild("ContentNode")
    child.title = "T" + numStr(ep.season) + "E" + numStr(ep.number) + "   " + ep.title
    child.AddFields({ epId: ep.id, epExt: ep.ext })
  end for
  m.episodeList.content = content

  if m.mode = "detail" and m.episodeList.hasFocus() = false and m.buttons <> invalid
    ' mantem o foco onde o usuario esta; nada a fazer
  end if

  ' Deep link de serie/episodio: toca direto o item pedido (ou o primeiro)
  if m.deepLink <> invalid and m.creds <> invalid
    want = dlValue(m.deepLink, "contentId")
    ep = findById(eps, want)
    if ep = invalid and m.deepLinkSeries <> "" then ep = eps[0]
    if ep = invalid then ep = eps[0]
    if ep <> invalid
      m.deepLink = invalid
      m.deepLinkSeries = ""
      openPlayer(seriesCandidates(m.creds, toStr(ep.id), firstOf(ep.ext, "mp4")), item.title)
    end if
  end if
end sub

sub onEpisodeSelected()
  list = m.episodeList
  if list = invalid then return
  node = list.content.getChild(list.itemSelected)
  if node = invalid then return
  epId = toStr(node["epId"])
  if epId = "" then return
  item = m.detailItem
  if item = invalid then return
  openPlayer(seriesCandidates(m.creds, epId, toStr(node["epExt"])), item.title)
end sub

sub onPlayDetail()
  item = m.detailItem
  if item = invalid then return
  openPlayer(movieCandidates(m.creds, item.id, item.ext, item.direct), item.title)
end sub

' ------------------------------------------------------------------
' Deep link
' ------------------------------------------------------------------

sub onDeepLink()
  args = m.top.deepLink
  if args = invalid then return
  m.deepLink = args
  resolveDeepLink()
end sub

sub resolveDeepLink()
  args = m.deepLink
  if args = invalid then return

  contentId = dlValue(args, "contentId")
  if contentId = ""
    m.deepLink = invalid
    return
  end if

  if isUrl(contentId)
    m.deepLink = invalid
    openPlayer([contentId], "Reproducao rapida")
    return
  end if

  if m.creds = invalid
    m.deepLink = invalid
    if m.mode <> "setup" then showSetup()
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
    m.deepLinkSeries = contentId
    showDetail(series)
    return
  end if

  if m.mode <> "loading" then m.deepLink = invalid
end sub

sub finishDeepLink()
  if m.deepLink = invalid then return
  resolveDeepLink()
  ' Serie abre a tela de detalhe e so toca quando a lista de episodios
  ' chega (onSeriesInfo); nao sobrescrever essa tela com a home.
  if m.mode = "detail" then return
  if m.deepLink <> invalid then showHome()
end sub

' ------------------------------------------------------------------
' Player
' ------------------------------------------------------------------

sub openPlayer(urls as Object, title as String)
  if m.mode = "player" then return
  m.savedView = m.view
  m.savedSection = m.section
  m.mode = "player"

  player = CreateObject("roSGNode", "PlayerView")
  player.zIndex = 10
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
  if player <> invalid and m.ui <> invalid then m.ui.removeChild(player)

  if m.savedView = "detail" and m.detailItem <> invalid
    showDetail(m.detailItem)
  else if m.savedView = "results" and m.searchTerm <> ""
    runSearch(m.searchTerm)
  else
    m.section = m.savedSection
    showHome()
  end if
end sub

' ------------------------------------------------------------------
' Teclas: transicoes entre menu, grade e episodios
' ------------------------------------------------------------------

function onKeyEvent(key as String, press as Boolean) as Boolean
  if not press then return false

  if key = "back"
    if m.mode = "player"
      closePlayer()
      return true
    else if m.mode = "detail"
      showHome()
      return true
    else if m.mode = "results"
      showHome()
      return true
    else if m.mode = "about"
      onAboutButton()
      return true
    end if
    return false
  end if

  if m.mode = "home" or m.mode = "results"
    if key = "info"
      if m.rail <> invalid
        m.rail.setFocus(true)
        return true
      end if
    else if key = "right"
      if focusIn(m.rail)
        if m.grid <> invalid
          m.grid.setFocus(true)
          return true
        end if
      end if
    else if key = "left"
      if focusIn(m.grid)
        if m.rail <> invalid
          m.rail.setFocus(true)
          return true
        end if
      end if
    else if key = "up"
      if focusIn(m.grid)
        if m.rail <> invalid
          m.rail.setFocus(true)
          return true
        end if
      end if
    else if key = "down"
      if focusIn(m.rail)
        if m.grid <> invalid
          m.grid.setFocus(true)
          return true
        end if
      end if
    end if
  end if

  if m.mode = "detail"
    if key = "up" or key = "left"
      if focusIn(m.episodeList)
        if m.buttons <> invalid
          m.buttons.setFocus(true)
          return true
        end if
      end if
    else if key = "down" or key = "right"
      if focusIn(m.buttons)
        if m.episodeList <> invalid
          m.episodeList.setFocus(true)
          return true
        end if
      end if
    end if
  end if

  return false
end function

' ------------------------------------------------------------------
' Preferencias do aparelho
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
