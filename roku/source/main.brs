sub Main(args as Dynamic)
  screen = CreateObject("roSGScreen")
  m.port = CreateObject("roMessagePort")
  screen.SetMessagePort(m.port)
  scene = screen.CreateScene("MainScene")

  ' Monitor de memória exigido pela certificação (ifAppMemoryMonitor).
  m.memory = CreateObject("roAppMemoryMonitor")
  m.memory.setMessagePort(m.port)
  m.memory.EnableMemoryWarningEvent(true)
  limit = m.memory.GetChannelMemoryLimit()
  m.memLimit = limit.maxForegroundMemory
  m.memAvailable = m.memory.GetChannelAvailableMemory()
  m.memPercent = m.memory.GetMemoryLimitPercent()

  ' Evento de memória geral via roDeviceInfo.
  m.deviceInfo = CreateObject("roDeviceInfo")
  m.deviceInfo.setMessagePort(m.port)
  m.deviceInfo.EnableLowGeneralMemoryEvent(true)
  m.memLevel = m.deviceInfo.GetGeneralMemoryLevel()

  screen.Show()

  ' Deep link na abertura: os parâmetros chegam em args (contentId/mediatype).
  ' O campo só é preenchido depois do Show() para que a MainView já esteja
  ' inicializada quando receber o encaminhamento.
  if args <> invalid and type(args) = "roAssociativeArray"
    scene.deepLink = args
  end if

  while true
    msg = wait(0, m.port)
    msgType = type(msg)
    if msgType = "roSGScreenEvent"
      if msg.IsScreenClosed() then return
    else if msgType = "roAppMemoryNotificationEvent"
      info = msg.getInfo()
      if info <> invalid
        print "Memoria: aviso " & Str(info.memoryUsagePercent) & "%"
      end if
    else if msgType = "roDeviceInfoEvent"
      info = msg.getInfo()
      if info <> invalid and info.generalMemoryLevel <> invalid
        print "Memoria: nivel geral " & Str(info.generalMemoryLevel)
        m.memLevel = info.generalMemoryLevel
      end if
    else if msgType = "roInputEvent"
      ' Deep link enquanto o canal está aberto (busca por voz, banners)
      if msg.IsInput()
        info = msg.GetInfo()
        if info <> invalid and type(info) = "roAssociativeArray"
          if info.DoesExist("contentid") or info.DoesExist("contentId") then
            scene.deepLink = info
          end if
        end if
      end if
    end if
  end while
end sub
