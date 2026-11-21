' Task que monitora a memória do canal (exigência de certificação da RSG 1.3).
'
' Roda em thread própria por dois motivos:
'  1. a API de memória (roAppMemoryMonitor) só existe no Roku OS 15.1+ —
'     em firmware mais antigo a chamada falha, e dentro de uma Task o erro
'     fica contido aqui, sem derrubar a tela do canal;
'  2. o aviso de memória chega pelo message port da Task, sem poluir o loop
'     principal do canal.

sub init()
  m.top.functionName = "runTask"
end sub

sub runTask()
  ' Firmware antigo: o canal segue funcionando, só sem o monitor.
  if not firmwareSuportaMemoria() then
    print "Memory monitor: firmware sem suporte a RSG 1.3 (Roku OS 15.1+)."
    return
  end if

  port = CreateObject("roMessagePort")

  monitor = CreateObject("roAppMemoryMonitor")
  monitor.setMessagePort(port)
  monitor.EnableMemoryWarningEvent(true)

  limit = monitor.GetChannelMemoryLimit()
  if limit <> invalid then
    print "Memory limit (foreground): " + Str(limit.maxForegroundMemory)
  end if
  print "Memory available: " + Str(monitor.GetChannelAvailableMemory())

  while true
    event = wait(0, port)
    if event = invalid then exit while
    if type(event) = "roAppMemoryNotificationEvent" then
      info = event.getInfo()
      if info <> invalid then
        print "Memory alert: " + Str(info.memoryUsagePercent) + "%"
      end if
    end if
  end while
end sub

' A memória monitorada (RSG 1.3) chegou no Roku OS 15.1.
function firmwareSuportaMemoria() as Boolean
  device = CreateObject("roDeviceInfo")
  version = device.GetVersion()
  if version = invalid then return false
  parts = version.Split(".")
  if parts.Count() < 2 then return false
  major = Val(parts[0])
  minor = Val(parts[1])
  if major > 15 then return true
  if major = 15 and minor >= 1 then return true
  return false
end function
