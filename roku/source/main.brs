sub Main(args as Dynamic)
  screen = CreateObject("roSGScreen")
  m.port = CreateObject("roMessagePort")
  screen.SetMessagePort(m.port)

  scene = screen.CreateScene("MainScene")
  screen.Show()

  ' Depois do Show: reaplica o foco que foi definido no init dos
  ' componentes (o Roku perde o foco no primeiro frame da cena).
  scene.callFunc("focusInitial", {})

  ' Abertura por deep link (roku://?contentId=...&mediatype=...).
  if args <> invalid then scene.callFunc("applyArgs", args)

  while true
    msg = wait(0, m.port)

    if type(msg) = "roSGScreenEvent"
      if msg.isScreenClosed() then return
    else if type(msg) = "roInputEvent"
      if msg.isInput()
        info = msg.GetInfo()
        if info <> invalid then scene.callFunc("applyArgs", info)
      end if
    end if
  end while
end sub
