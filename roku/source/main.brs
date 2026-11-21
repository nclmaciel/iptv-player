sub Main(args as Dynamic)
  screen = CreateObject("roSGScreen")
  m.port = CreateObject("roMessagePort")
  screen.SetMessagePort(m.port)
  scene = screen.CreateScene("MainScene")
  screen.Show()
  print "DIAG 2.0: main chegou ao Show"
  while true
    msg = wait(0, m.port)
    if type(msg) = "roSGScreenEvent"
      if msg.IsScreenClosed() then return
    end if
  end while
end sub
