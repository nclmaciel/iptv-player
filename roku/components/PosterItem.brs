' Capa de um item da grade (RowList).
' A geometria vem do XML (180x258 de capa + 42 de titulo).

sub init()
  m.glow = m.top.findNode("glow")
  m.bg = m.top.findNode("bg")
  m.poster = m.top.findNode("poster")
  m.initials = m.top.findNode("initials")
  m.shade = m.top.findNode("shade")
  m.badge = m.top.findNode("badge")
  m.title = m.top.findNode("title")

  m.initials.font = itemFont(34, true)
  m.badge.font = itemFont(13, true)
  m.title.font = itemFont(16, false)
  m.badge.color = "0xFFFFFFFF"
  m.shade.visible = false
end sub

function itemFont(size as Integer, bold as Boolean) as Object
  f = CreateObject("roSGNode", "Font")
  if bold
    f.uri = "font:MediumBoldSystemFont"
  else
    f.uri = "font:MediumSystemFont"
  end if
  f.size = size
  return f
end function

function fieldText(node as Object, key as String) as String
  if node = invalid then return ""
  value = node[key]
  if value = invalid then return ""
  if type(value) = "String" or type(value) = "roString" then return value
  return ""
end function

sub onContent()
  item = m.top.itemContent
  if item = invalid then return

  title = fieldText(item, "noxTitle")
  if title = "" then title = fieldText(item, "title")
  m.title.text = title

  poster = fieldText(item, "noxPoster")
  if poster = "" then poster = fieldText(item, "HDPosterUrl")
  if poster = "" then poster = fieldText(item, "SDPosterUrl")

  m.poster.uri = ""
  m.poster.uri = poster

  rating = fieldText(item, "noxRating")
  kind = fieldText(item, "noxKind")

  badge = ""
  if rating <> "" then badge = "NOTA " + rating
  if kind = "live" and rating = "" then badge = "AO VIVO"

  m.badge.text = badge
  if badge = ""
    m.shade.visible = false
  else
    m.shade.visible = true
  end if

  if poster = ""
    m.initials.text = initialsOf(title)
    m.initials.visible = true
  else
    m.initials.text = ""
    m.initials.visible = false
  end if
end sub

function initialsOf(title as String) as String
  words = title.Split(" ")
  out = ""
  for each word in words
    w = word.Trim()
    if w <> ""
      out = out + UCase(Left(w, 1))
      if Len(out) >= 2 then exit for
    end if
  end for
  if out = "" then out = "?"
  return out
end function

sub onFocus()
  focused = m.top.focusPercent > 0.01
  m.glow.visible = focused
  if focused
    m.bg.color = "0x241D3DFF"
    m.title.color = "0xFFFFFFFF"
  else
    m.bg.color = "0x1A152BFF"
    m.title.color = "0xD6D2E6FF"
  end if
end sub
