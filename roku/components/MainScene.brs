' Build de diagnóstico: só prova que a cena monta e aparece na TV.

sub init()
  m.top.backgroundUri = ""
  m.top.backgroundColor = "0x008800FF"
  m.top.setFocus(true)
  label = m.top.findNode("diag")
  if label <> invalid then label.text = "DIAG 2.0 - cena ok"
  print "DIAG 2.0: init da MainScene rodou"
end sub
