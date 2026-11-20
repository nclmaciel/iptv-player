' Task que baixa uma URL e devolve { ok, status, body, json, error }.
' Roda em thread própria; o componente principal observa o campo result.

sub init()
  m.top.functionName = "runTask"
end sub

sub runTask()
  result = { ok: false, status: 0, body: "", error: "" }
  url = m.top.url

  if url = ""
    result.error = "URL vazia."
    m.top.result = result
    return
  end if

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
  transfer.AddHeader("User-Agent", "NoxPlayer/1.0")
  transfer.AddHeader("Accept", "application/json, text/plain, */*")

  if not transfer.AsyncGetToString()
    result.error = "Nao foi possivel iniciar a conexao."
    m.top.result = result
    return
  end if

  event = wait(60000, port)
  if event = invalid
    transfer.AsyncCancel()
    result.error = "O provedor demorou demais para responder."
    m.top.result = result
    return
  end if

  if type(event) <> "roUrlEvent"
    result.error = "Resposta inesperada da rede."
    m.top.result = result
    return
  end if

  status = event.GetResponseCode()
  body = event.GetString()

  if body = invalid then body = ""
  result.status = status
  result.body = body

  if status <= 0
    reason = event.GetFailureReason()
    if reason = invalid or reason = "" then reason = "sem conexao"
    result.error = "Falha de rede: " + reason + "."
    m.top.result = result
    return
  end if

  if status < 200 or status >= 300
    result.error = "O provedor respondeu HTTP " + status.ToStr() + "."
    m.top.result = result
    return
  end if

  text = body.Trim()
  if text = ""
    result.ok = true
    m.top.result = result
    return
  end if

  first = Left(text, 1)
  if first = "{" or first = "["
    parsed = ParseJSON(text)
    if parsed = invalid
      result.error = "O provedor devolveu um JSON invalido."
    else
      result.json = parsed
      result.ok = true
    end if
  else
    ' HTML costuma ser bloqueio, captcha ou pagina de erro do painel.
    result.error = "O provedor respondeu com HTML em vez dos dados (bloqueio ou captcha)."
  end if

  m.top.result = result
end sub
