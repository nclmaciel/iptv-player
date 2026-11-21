sub init()
  m.border = m.top.findNode("border")
  m.bg = m.top.findNode("bg")
  m.poster = m.top.findNode("poster")
  m.initials = m.top.findNode("initials")
  m.badge = m.top.findNode("badge")
  m.title = m.top.findNode("title")

  'size do item é definido pelo RowList (rowItemSize); Group não tem
'width/height, e o boundingRect sai do retângulo interno de 200x300.
  m.initials.font = itemFont(40, true)
  m.badge.font = itemFont(17, false)
  m.title.font = itemFont(20, false)
  m.badge.color = "0xE7E2FFFF"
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

  title = fieldText(item, "title")
  if title = "" then title = fieldText(item, "noxTitle")
  m.title.text = title

  poster = fieldText(item, "noxPoster")
  if poster = ""
    poster = fieldText(item, "HDPosterUrl")
  end if
  if poster = ""
    poster = fieldText(item, "SDPosterUrl")
  end if
  m.poster.uri = ""
  m.poster.uri = poster

  rating = fieldText(item, "noxRating")
  kind = fieldText(item, "noxKind")
  if rating <> ""
    m.badge.text = "★ " + rating
  else if kind = "live"
    m.badge.text = "AO VIVO"
  else
    m.badge.text = ""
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
  m.border.visible = focused
  if focused
    m.bg.color = "0x221D36FF"
  else
    m.bg.color = "0x191627FF"
  end if
end sub
