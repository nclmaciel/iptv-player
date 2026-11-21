' Player em tela cheia. Recebe os enderecos possiveis do mesmo titulo
' (HLS primeiro) e tenta o proximo quando um falha.

sub init()
  m.video = m.top.findNode("video")
  m.status = m.top.findNode("status")
  m.caption = m.top.findNode("caption")
  m.video.observeField("state", "onVideoState")
  m.urls = []
  m.index = 0
  m.isClosed = false
  m.top.setFocus(true)
end sub

sub onTitle()
  m.caption.text = m.top.title
end sub

sub onCandidates()
  urls = m.top.candidates
  if urls = invalid then urls = []
  m.urls = urls
  m.index = 0
  m.isClosed = false
  if m.urls.Count() = 0
    fail("Nenhum endereco de video disponivel.")
    return
  end if
  playCurrent()
end sub

sub playCurrent()
  if m.index >= m.urls.Count()
    fail("Nao foi possivel reproduzir. O provedor pode nao servir este conteudo em um formato suportado pela TV.")
    return
  end if

  url = m.urls[m.index]
  content = CreateObject("roSGNode", "ContentNode")
  content.url = url
  content.title = m.top.title
  content.streamformat = formatForUrl(url)
  m.video.content = content
  m.video.control = "play"
  m.status.visible = true
  m.status.text = "Carregando..."
  m.top.setFocus(true)
end sub

sub onVideoState()
  state = m.video.state

  if state = "playing"
    m.status.visible = false
  else if state = "buffering"
    m.status.visible = true
    m.status.text = "Carregando..."
  else if state = "finished"
    if m.urls.Count() > 1 and m.index + 1 < m.urls.Count()
      m.index = m.index + 1
      playCurrent()
    else
      closeSelf()
    end if
  else if state = "error"
    m.index = m.index + 1
    if m.index < m.urls.Count()
      playCurrent()
    else
      detail = "Erro " + numStr(m.video.errorCode) + "."
      if toStr(m.video.errorStr) <> "" then detail = detail + " " + toStr(m.video.errorStr)
      fail(detail + " Volte e tente outro titulo.")
    end if
  end if
end sub

sub fail(message as String)
  m.video.control = "stop"
  m.status.visible = true
  m.status.text = message
  m.top.setFocus(true)
end sub

sub closeSelf()
  if m.isClosed then return
  m.isClosed = true
  m.video.control = "stop"
  m.top.closed = true
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
  if not press then return false

  if key = "back"
    closeSelf()
    return true
  end if

  if key = "play"
    state = m.video.state
    if state = "playing"
      m.video.control = "pause"
    else if state = "paused"
      m.video.control = "resume"
    end if
    return true
  end if

  return false
end function
