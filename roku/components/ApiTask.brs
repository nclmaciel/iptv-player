' Task que baixa uma URL e devolve { ok, status, body, json, error }.
' Roda em thread própria; o componente principal observa o campo result.

sub init()
  m.top.functionName = "runTask"
end sub

sub runTask()
  url = m.top.url

  if url = ""
    m.top.result = { ok: false, status: 0, body: "", json: invalid, error: "URL vazia." }
    return
  end if

  ' Muitos painéis Xtream montam uma proteção anti-bot que recusa
  ' requisições fora do formato que eles esperam (User-Agent e Accept). O
  ' sintoma é varieso: HTTP 500, 404 ou uma página HTML de captcha. Por isso
  ' tentamos três combinações antes de desistir: se o provedor aceitar
  ' qualquer uma delas, o canal funciona normalmente.
  attempts = [
    { ua: "NoxPlayer/1.0", accept: "*/*", lang: true },
    { ua: "NoxPlayer/1.0", accept: "application/json, text/plain, */*", lang: true },
    { ua: "", accept: "*/*", lang: false }
  ]

  last = { ok: false, status: 0, body: "", json: invalid, error: "sem resposta do provedor." }
  for each attempt in attempts
    last = fetchUrl(url, attempt.ua, attempt.accept, attempt.lang)
    if last.ok then exit for
  end for

  m.top.result = last
end sub

' Baixa a URL e interpreta a resposta.
' Retorna { ok, status, body, json, error }.
function fetchUrl(url as String, ua as String, accept as String, withLang as Boolean) as Object
  out = { ok: false, status: 0, body: "", json: invalid, error: "" }

  port = CreateObject("roMessagePort")
  transfer = CreateObject("roUrlTransfer")
  transfer.SetUrl(url)
  transfer.SetMessagePort(port)
  ' InitClientCertificates() está depreciado na RSG 1.3 — o certificado do
  ' CA (ca-bundle.crt) já é carregado pelo SetCertificatesFile; não há mais
  ' necessidade de inicializar certificados de cliente.
  transfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
  transfer.EnableEncodings(true)
  transfer.RetainBodyOnError(true)
  transfer.SetTimeout(45)
  if ua <> "" then transfer.AddHeader("User-Agent", ua)
  transfer.AddHeader("Accept", accept)
  if withLang then transfer.AddHeader("Accept-Language", "pt-BR,pt;q=0.9,en;q=0.8")

  if not transfer.AsyncGetToString()
    out.error = "Nao foi possivel iniciar a conexao."
    return out
  end if

  event = wait(60000, port)
  if event = invalid
    transfer.AsyncCancel()
    out.error = "O provedor demorou demais para responder."
    return out
  end if

  if type(event) <> "roUrlEvent"
    out.error = "Resposta inesperada da rede."
    return out
  end if

  status = event.GetResponseCode()
  body = event.GetString()

  if body = invalid then body = ""
  out.status = status
  out.body = body

  if status <= 0
    reason = event.GetFailureReason()
    if reason = invalid or reason = "" then reason = "sem conexao"
    out.error = "Falha de rede: " + reason + "."
    return out
  end if

  if status < 200 or status >= 300
    out.error = "O provedor respondeu HTTP " + status.ToStr() + "."
    return out
  end if

  text = body.Trim()
  if text = ""
    out.ok = true
    return out
  end if

  first = Left(text, 1)
  if first = "{" or first = "["
    parsed = ParseJSON(text)
    if parsed = invalid
      out.error = "O provedor devolveu um JSON invalido."
    else
      out.json = parsed
      out.ok = true
    end if
  else
    ' HTML costuma ser bloqueio, captcha ou pagina de erro do painel.
    out.error = "O provedor respondeu com HTML em vez dos dados (bloqueio ou captcha)."
  end if

  return out
end function
