' Scene principal do canal.
'
' O Scene recebe os parâmetros de abertura do deep link (roku://?contentId=...)
' e os encaminha para a MainView, que resolve o conteúdo e toca.
'
' O monitor de memória (roAppMemoryMonitor) roda em components/MemoryTask,
' em thread separada: a API só existe no Roku OS 15.1+ e um erro aqui não
' pode derrubar a tela do canal.

' ------------------------------------------------------------------
' Inicialização / fundo
' ------------------------------------------------------------------

sub init()
  ' Fundo desenhado pela própria Scene: garante um primeiro frame visível
  ' (tira o splash do sistema) mesmo que a MainView falhe.
  m.top.backgroundUri = ""
  m.top.backgroundColor = "0x1B1035FF"
  m.top.setFocus(true)
end sub

' ------------------------------------------------------------------
' Deep linking
' ------------------------------------------------------------------

' Chamado quando o campo `deepLink` da Scene muda (abertura do canal com
' roku://... ou um roInputEvent durante a execução).
sub onDeepLink()
  view = invalid
  if m.top <> invalid then view = m.top.findNode("mainView")
  if view = invalid then view = m.findNode("mainView")
  if view = invalid then return
  ' A MainView lê o valor no campo da Scene (m.top.deepLink).
  view.onDeepLink()
end sub

' ------------------------------------------------------------------
' Eventos da Scene
' ------------------------------------------------------------------

sub onMessage(msg as Object)
  if type(msg) = "roSGScreenEvent" then
    if msg.IsScreenClosed() then return
  end if
end sub
