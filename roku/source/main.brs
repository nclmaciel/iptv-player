sub Main(args as Dynamic)
  screen = CreateObject("roSGScreen")
  m.port = CreateObject("roMessagePort")
  screen.SetMessagePort(m.port)
  scene = screen.CreateScene("MainScene")

  ' NOTA: o monitor de memória (roAppMemoryMonitor) vive numa Task própria
  ' (components/MemoryTask). Criar esse componente aqui quebraria o canal
  ' em firmwares antigos (a API só existe no Roku OS 15.1+) porque o erro
  ' aconteceria antes do screen.Show(), deixando a tela preta.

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
