' Diagnóstico: cena + MainView, sem deep link e sem monitor de memória.

sub init()
  m.top.backgroundUri = ""
  m.top.backgroundColor = "0x008800FF"
  ' IMPORTANTE: não chamar m.top.setFocus(true) aqui. A MainView já coloca
  ' o foco no botão "Conectar"; focar a Scene depois rouba o foco e o
  ' controle remoto para de responder.
  label = m.top.findNode("diag")
  if label <> invalid then label.text = "DIAG 2.2 - cena ok"
  print "DIAG 2.2: MainScene init"
end sub
