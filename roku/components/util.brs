' Funções compartilhadas pelos componentes do canal (incluídas via pkg:/components/util.brs).

function numStr(value as Dynamic) as String
  if value = invalid then return ""
  t = type(value)
  numeric = t = "Integer" or t = "roInt" or t = "roFloat" or t = "Float" or t = "roDouble" or t = "Double"
  if not numeric then return ""
  n = Int(value)
  if n < 0 then return "-" + numStr(-n)
  if n = 0 then return "0"
  s = ""
  while n > 0
    d = n mod 10
    s = Mid("0123456789", d + 1, 1) + s
    n = n \ 10
  end while
  return s
end function

' Junta partes com o separador " · " ignorando vazias.
function joinParts(parts as Object) as String
  out = ""
  for each part in parts
    if part <> ""
      if out <> "" then out = out + "  ·  "
      out = out + part
    end if
  end for
  return out
end function

function toStr(value as Dynamic) as String
  if value = invalid then return ""
  t = type(value)
  if t = "String" or t = "roString" then return value
  if t = "Integer" or t = "roInt" or t = "LongInteger" then return numStr(value)
  if t = "Float" or t = "roFloat" or t = "Double" or t = "roDouble" then return numStr(Int(value))
  if t = "Boolean" or t = "roBoolean" then
    if value then return "true"
    return "false"
  end if
  return ""
end function

function toInt(value as Dynamic) as Integer
  s = toStr(value).Trim()
  if s = "" then return -1
  sign = 1
  if Left(s, 1) = "-" then
    sign = -1
    s = Right(s, Len(s) - 1)
  end if
  n = 0
  for i = 1 to Len(s)
    ch = Mid(s, i, 1)
    if ch < "0" or ch > "9" then return -1
    n = n * 10 + (Asc(ch) - 48)
  end for
  return n * sign
end function

function firstOf(value as Dynamic, fallback as String) as String
  s = toStr(value).Trim()
  if s = "" then return fallback
  return s
end function

function safeArray(value as Dynamic) as Object
  if value = invalid then return []
  if type(value) = "roArray" then return value
  return []
end function

' ------------------------------------------------------------------
' URL / credenciais Xtream
' ------------------------------------------------------------------

function hexToInt(hex as String) as Integer
  n = 0
  for i = 1 to Len(hex)
    ch = LCase(Mid(hex, i, 1))
    if ch >= "0" and ch <= "9" then
      d = Asc(ch) - 48
    else if ch >= "a" and ch <= "f" then
      d = Asc(ch) - 87
    else
      return -1
    end if
    n = n * 16 + d
  end for
  return n
end function

function urlDecode(value as String) as String
  out = ""
  i = 1
  n = Len(value)
  while i <= n
    ch = Mid(value, i, 1)
    if ch = "%" and i + 2 <= n
      code = hexToInt(Mid(value, i + 1, 2))
      if code >= 0 then
        out = out + Chr(code)
        i = i + 3
      else
        out = out + ch
        i = i + 1
      end if
    else if ch = "+" then
      out = out + " "
      i = i + 1
    else
      out = out + ch
      i = i + 1
    end if
  end while
  return out
end function

function hex2(code as Integer) as String
  digits = "0123456789ABCDEF"
  hi = code \ 16
  lo = code mod 16
  return Mid(digits, hi + 1, 1) + Mid(digits, lo + 1, 1)
end function

function urlEncode(value as String) as String
  out = ""
  for i = 1 to Len(value)
    ch = Mid(value, i, 1)
    c = Asc(ch)
    keep = (c >= 48 and c <= 57) or (c >= 65 and c <= 90) or (c >= 97 and c <= 122)
    if keep or ch = "-" or ch = "_" or ch = "." or ch = "~" then
      out = out + ch
    else
      out = out + "%" + hex2(c)
    end if
  end for
  return out
end function

function queryValue(query as String, key as String) as String
  for each pair in query.Split("&")
    kv = pair.Split("=")
    if kv.Count() >= 2
      if kv[0] = key then return urlDecode(kv[1])
    end if
  end for
  return ""
end function

' Aceita get.php?username=..&password=.. (ou player_api.php?...).
function playlistCreds(url as String) as Object
  value = url.Trim()
  parts = value.Split("?")
  if parts.Count() < 2 then return invalid

  base = parts[0]
  query = parts[1]

  schemeParts = base.Split("://")
  if schemeParts.Count() < 2 then return invalid
  scheme = LCase(schemeParts[0])
  hostParts = schemeParts[1].Split("/")
  if hostParts.Count() < 1 then return invalid
  host = hostParts[0]
  if host = "" then return invalid

  user = queryValue(query, "username")
  pass = queryValue(query, "password")
  if user = "" or pass = "" then return invalid

  return { base: scheme + "://" + host + "/", user: user, pass: pass, host: host }
end function

function apiUrl(creds as Object, params as String) as String
  url = creds.base + "player_api.php?username=" + urlEncode(creds.user) + "&password=" + urlEncode(creds.pass)
  if params <> "" then url = url + "&" + params
  return url
end function

' ------------------------------------------------------------------
' Formato de vídeo
' ------------------------------------------------------------------

function formatForUrl(url as String) as String
  low = LCase(url)
  if Instr(1, low, ".m3u8") > 0 then return "hls"
  if Instr(1, low, ".mkv") > 0 then return "mkv"
  if Instr(1, low, ".mp3") > 0 then return "mp3"
  return "mp4"
end function

' Endereços possíveis de um canal ao vivo, do mais provável ao menos.
' HLS primeiro: o Roku toca HLS nativamente, TS cru não.
function liveCandidates(creds as Object, streamId as String, direct as String) as Object
  urls = []
  if direct <> "" then urls.Push(direct)
  urls.Push(creds.base + "live/" + creds.user + "/" + creds.pass + "/" + streamId + ".m3u8")
  urls.Push(creds.base + creds.user + "/" + creds.pass + "/" + streamId)
  urls.Push(creds.base + creds.user + "/" + creds.pass + "/" + streamId + ".m3u8")
  urls.Push(creds.base + "live/" + creds.user + "/" + creds.pass + "/" + streamId + ".ts")
  return urls
end function

function movieCandidates(creds as Object, streamId as String, ext as String, direct as String) as Object
  urls = []
  if direct <> "" then urls.Push(direct)
  e = ext
  if e = "" then e = "mp4"
  urls.Push(creds.base + "movie/" + creds.user + "/" + creds.pass + "/" + streamId + "." + e)
  urls.Push(creds.base + "movie/" + creds.user + "/" + creds.pass + "/" + streamId)
  urls.Push(creds.base + creds.user + "/" + creds.pass + "/" + streamId + "." + e)
  return urls
end function

function seriesCandidates(creds as Object, episodeId as String, ext as String) as Object
  urls = []
  e = ext
  if e = "" then e = "mp4"
  urls.Push(creds.base + "series/" + creds.user + "/" + creds.pass + "/" + episodeId + "." + e)
  urls.Push(creds.base + "series/" + creds.user + "/" + creds.pass + "/" + episodeId)
  urls.Push(creds.base + creds.user + "/" + creds.pass + "/" + episodeId + "." + e)
  return urls
end function

' ------------------------------------------------------------------
' Conteúdo adulto: a categoria do provedor é o sinal confiável;
' a palavra precisa casar inteira (ou ser prefixo, para 4+ letras).
' ------------------------------------------------------------------

function adultWords() as Object
  return ["xxx", "porn", "pornographic", "adult", "sex", "sexual", "sexy", "erotic", "hentai", "fetish", "nude", "nudes", "nudismo", "stripper", "playboy", "onlyfans", "brazzers", "milf", "naughty", "camgirl", "camsoda"]
end function

function tokensOf(value as String) as Object
  s = LCase(value)
  out = []
  cur = ""
  for i = 1 to Len(s)
    ch = Mid(s, i, 1)
    isLetter = (ch >= "a" and ch <= "z") or (ch >= "0" and ch <= "9")
    if isLetter
      cur = cur + ch
    else if cur <> ""
      out.Push(cur)
      cur = ""
    end if
  end for
  if cur <> "" then out.Push(cur)
  return out
end function

function isAdultName(name as String) as Boolean
  words = adultWords()
  for each token in tokensOf(name)
    for each word in words
      if token = word then return true
      if Len(word) >= 4 and Left(token, Len(word)) = word then return true
    end for
  end for
  return false
end function

' ------------------------------------------------------------------
' Limpeza / normalização
' ------------------------------------------------------------------

function lastCharIndex(text as String, ch as String) as Integer
  idx = 0
  for i = 1 to Len(text)
    if Mid(text, i, 1) = ch then idx = i
  end for
  return idx
end function

function isDigits(text as String) as Boolean
  if text = "" then return false
  for i = 1 to Len(text)
    ch = Mid(text, i, 1)
    if ch < "0" or ch > "9" then return false
  end for
  return true
end function

' Tira o ano do fim do título: "Filme (2018)", "Filme (2018) [4K]".
function cleanTitle(value as String) as String
  t = value.Trim()
  for pass = 1 to 3
    last = Right(t, 1)
    if last = "]"
      bracketPos = lastCharIndex(t, "[")
      if bracketPos > 0 then t = Left(t, bracketPos - 1).Trim()
    else if last = ")"
      bracketPos = lastCharIndex(t, "(")
      if bracketPos > 0
        inside = Mid(t, bracketPos + 1, Len(t) - bracketPos - 1)
        if Len(inside) = 4 and isDigits(inside) then t = Left(t, bracketPos - 1).Trim()
      end if
    end if
  end for
  return t
end function

function cleanRating(value as Dynamic) as String
  r = toStr(value).Trim()
  if r = "" or r = "0" or r = "0.0" or r = "0.00" then return ""
  return r
end function

function mapCategories(list as Dynamic) as Object
  map = {}
  for each item in safeArray(list)
    if type(item) = "roAssociativeArray"
      id = toStr(item.category_id)
      name = toStr(item.category_name).Trim()
      if id <> "" then map[id] = name
    end if
  end for
  return map
end function

' kind: "live" ou "movie"
function normalizeStreams(raw as Dynamic, kind as String, cats as Object) as Object
  out = []
  seen = {}
  for each item in safeArray(raw)
    if type(item) <> "roAssociativeArray" then continue for
    if toStr(item.is_adult) = "1" then continue for
    title = cleanTitle(toStr(item.name))
    if title = "" then continue for
    catId = toStr(item.category_id)
    cat = ""
    if cats.DoesExist(catId) then cat = cats[catId]
    if cat <> "" and isAdultName(cat) then continue for
    if isAdultName(title) then continue for
    key = LCase(title)
    if seen.DoesExist(key) then continue for
    seen[key] = true
    out.Push({
      kind: kind,
      id: toStr(item.stream_id),
      title: title,
      poster: toStr(item.stream_icon),
      ext: firstOf(item.container_extension, "mp4"),
      cat: cat,
      rating: cleanRating(item.rating),
      direct: toStr(item.direct_source)
    })
  end for
  return out
end function

function normalizeSeries(raw as Dynamic, cats as Object) as Object
  out = []
  seen = {}
  for each item in safeArray(raw)
    if type(item) <> "roAssociativeArray" then continue for
    title = cleanTitle(toStr(item.name))
    if title = "" then continue for
    catId = toStr(item.category_id)
    cat = ""
    if cats.DoesExist(catId) then cat = cats[catId]
    if cat <> "" and isAdultName(cat) then continue for
    if isAdultName(title) then continue for
    key = LCase(title)
    if seen.DoesExist(key) then continue for
    seen[key] = true
    out.Push({
      kind: "series",
      id: toStr(item.series_id),
      title: title,
      poster: toStr(item.cover),
      ext: "mp4",
      cat: cat,
      rating: cleanRating(item.rating),
      direct: ""
    })
  end for
  return out
end function

' Ordena episódios por temporada e número (bubble sort; listas pequenas).
sub sortEpisodes(eps as Object)
  n = eps.Count()
  if n < 2 then return
  for i = 0 to n - 2
    for j = 0 to n - 2 - i
      a = eps[j]
      b = eps[j + 1]
      swap = false
      if a.season > b.season
        swap = true
      else if a.season = b.season and a.number > b.number
        swap = true
      end if
      if swap
        eps[j] = b
        eps[j + 1] = a
      end if
    end for
  end for
end sub

' ------------------------------------------------------------------
' Playlist de demonstração publicada pelo projeto (conteúdo livre).
' Usada pelo deep linking numa instalação sem playlist propria, porque
' o testador da Roku precisa conseguir abrir um item de conteúdo.

function demoPlaylistUrl() as String
  return "https://noxplayer-web.vercel.app/get.php?username=demo&password=demo&type=m3u_plus"
end function

' ------------------------------------------------------------------
' Deep linking (roku://...): parâmetros e busca por id
' ------------------------------------------------------------------

function isUrl(text as String) as Boolean
  t = LCase(text.Trim())
  if Instr(1, t, "http://") = 1 then return true
  if Instr(1, t, "https://") = 1 then return true
  return false
end function

' Valor de um parâmetro do deep link, procurando contentId/mediatype
' em qualquer capitalização (o Roku costuma mandar "contentid" minúsculo).
function dlValue(args as Dynamic, key as String) as String
  if args = invalid or type(args) <> "roAssociativeArray" then return ""
  low = LCase(key)
  if args.DoesExist(key) then return toStr(args[key]).Trim()
  for each k in args.Keys()
    if LCase(k) = low then return toStr(args[k]).Trim()
  end for
  return ""
end function

function findById(list as Object, id as String) as Dynamic
  if id = "" then return invalid
  for each item in safeArray(list)
    if type(item) = "roAssociativeArray"
      if toStr(item.id) = id then return item
    end if
  end for
  return invalid
end function
