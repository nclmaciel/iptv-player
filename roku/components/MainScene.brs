sub onMessage(msg as Object)
  msgType = type(msg)
  if msgType = "roAppMemoryNotificationEvent"
    info = msg.getInfo()
    print "Memory alert: " + info.memoryUsagePercent + "%"
  else if msgType = "roDeviceInfoEvent"
    info = msg.getInfo()
    if info.generalMemoryLevel <> invalid
      print "General memory level: " + info.generalMemoryLevel
    end if
  end if
  if msgType = "roSGScreenEvent"
    if msg.IsScreenClosed() then return
  end if
end sub