' Scene principal do canal.
'
' O Scene recebe os parâmetros de abertura do deep link (roku://?contentId=...)
' e os encaminha para a MainView, que resolve o conteúdo e toca.
'
' Também trata os avisos de memória exigidos pela certificação: o
' roAppMemoryMonitor e o roDeviceInfo mandam eventos para o message port da
' Scene, e o handler registra o nível para o log do canal.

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
' Eventos de memória
' ------------------------------------------------------------------

sub onMessage(msg as Object)
  msgType = type(msg)
  if msgType = "roAppMemoryNotificationEvent"
    info = msg.getInfo()
    if info <> invalid
      print "Memory alert: " & Str(info.memoryUsagePercent) & "%"
    end if
  else if msgType = "roDeviceInfoEvent"
    info = msg.getInfo()
    if info <> invalid and info.generalMemoryLevel <> invalid
      print "General memory level: " & Str(info.generalMemoryLevel)
    end if
  end if
  if msgType = "roSGScreenEvent"
    if msg.IsScreenClosed() then return
  end if
end sub
