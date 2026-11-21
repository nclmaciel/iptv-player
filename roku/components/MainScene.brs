' Cena raiz do canal. Nao coloca foco aqui: quem recebe o controle
' remoto e o menu/grade da MainView.

sub init()
  m.top.backgroundUri = ""
  m.top.backgroundColor = "0x0B0915FF"
end sub

' Chamado pelo source/main.brs depois de screen.Show(). Foco definido no
' init dos componentes se perde quando a cena e exibida, por isso o foco
' e reaplicado neste ponto.
sub focusInitial()
  view = m.top.findNode("mainView")
  if view <> invalid then view.callFunc("focusDefault", {})
end sub

' Parametros de abertura (roku://?contentId=...).
sub applyArgs(args as Dynamic)
  if args = invalid then return
  if type(args) <> "roAssociativeArray" then return
  if args.Count() = 0 then return

  view = m.top.findNode("mainView")
  if view <> invalid then view.deepLink = args
end sub

' Campo deepLink da cena (usado tambem por testes via ECP).
sub onDeepLink()
  args = m.top.deepLink
  if args = invalid then return
  view = m.top.findNode("mainView")
  if view <> invalid then view.deepLink = args
end sub
