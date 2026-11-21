' Diagnóstico: cena + MainView, sem deep link e sem monitor de memória.

sub init()
  m.top.backgroundUri = ""
  m.top.backgroundColor = "0x008800FF"
  m.top.setFocus(true)
  label = m.top.findNode("diag")
  if label <> invalid then label.text = "DIAG 2.1 - cena ok"
  print "DIAG 2.1: MainScene init"
end sub
