#Requires -Version 5.1
<#
.SYNOPSIS
    Instala o canal no Roku e baixa o .pkg assinado para a Roku Streaming Store.

.DESCRIPTION
    O .pkg só pode ser assinado pelo hardware de um Roku em modo
    desenvolvedor (genkey + Packager). Este script automatiza as três etapas
    pelo instalador web do aparelho:

      1. envia roku/nox-player-roku.zip para /plugin_install;
      2. chama /plugin_package (o Roku assina e criptografa o pacote);
      3. baixa o .pkg de /pkgs/... para roku/NoxPlayer.pkg.

    Requisitos: TV em modo desenvolvedor, ligada, na mesma rede do PC e com
    a chave de assinatura já gerada (rode `genkey` por telnet na porta 8080
    uma única vez). Sem a chave, o passo 2 falha — o script avisa.

.EXAMPLE
    .\package.ps1 -DeviceIp 192.168.1.50 -Password (Read-Host -AsSecureString)

.EXAMPLE
    # Depois de gerar a chave, empacotar uma nova versão
    .\package.ps1 -DeviceIp 192.168.1.50 -Password $senha -OutPath .\NoxPlayer-1.0.2.pkg
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$DeviceIp,

    [Parameter(Mandatory = $true)]
    [securestring]$Password,

    [string]$AppName = "Nox Player",

    [string]$ZipPath = (Join-Path $PSScriptRoot "nox-player-roku.zip"),

    [string]$OutPath = (Join-Path $PSScriptRoot "NoxPlayer.pkg"),

    [switch]$KeepInstalled
)

$ErrorActionPreference = "Stop"

function Get-PlainText([securestring]$Secure) {
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

function Invoke-Roku {
    param(
        [string]$Path,
        [string[]]$Fields
    )
    $curlArgs = @("--silent", "--show-error", "--anyauth", "--max-time", "180",
        "--user", "rokudev:$script:PlainPassword")
    foreach ($f in $Fields) { $curlArgs += @("-F", $f) }
    $curlArgs += "http://$DeviceIp$Path"

    $output = & curl.exe @curlArgs 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Falha de rede ao chamar $Path (curl $LASTEXITCODE): $output"
    }
    return ($output | Out-String)
}

if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) {
    throw "curl.exe não encontrado (vem com o Windows 10+). Instale o curl ou use o instalador web em http://$DeviceIp/."
}
if (-not (Test-Path $ZipPath)) {
    throw "Pacote não encontrado: $ZipPath. Gere com o README (seção 'Gerar o pacote de novo')."
}

$zip = Get-Item $ZipPath
$script:PlainPassword = Get-PlainText $Password

Write-Host "1/3  Enviando $($zip.Name) ($([math]::Round($zip.Length / 1KB, 1)) KB) para $DeviceIp ..."
$install = Invoke-Roku "/plugin_install" @("mysubmit=Install", "archive=@$($zip.FullName)", "passwd=")
if ($install -match "(?i)install (success|failure)|error|failed") {
    $status = $Matches[0]
    Write-Host "     Resultado: $status"
}
if ($install -match "(?i)install failure|error") {
    throw "O Roku recusou a instalação. Resposta: $($install.Trim())"
}

Write-Host "2/3  Assinando o pacote (pode levar até um minuto) ..."
$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$package = Invoke-Roku "/plugin_package" @(
    "mysubmit=Package",
    "app_name=$AppName",
    "passwd=$script:PlainPassword",
    "pkg_time=$stamp"
)

$link = [regex]::Match($package, 'href="([^"]+\.pkg)"').Groups[1].Value
if (-not $link) {
    if ($package -match "(?i)genkey|no key|key.*not|not.*key") {
        throw @"
O aparelho ainda não tem chave de assinatura.
Rode uma vez, do PC:  telnet $DeviceIp 8080
e digite:             genkey
Guarde o Dev ID e a senha que aparecerem e rode este script de novo.
"@
    }
    throw "O Roku não devolveu um .pkg. Resposta: $($package.Trim())"
}

if ($link.StartsWith("/")) { $link = "http://$DeviceIp$link" }
elseif ($link -notmatch "^https?://") { $link = "http://$DeviceIp/$link" }

Write-Host "3/3  Baixando $link"
& curl.exe --silent --show-error --anyauth --max-time 300 --user "rokudev:$script:PlainPassword" -o $OutPath $link
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $OutPath)) {
    throw "Não consegui baixar o pacote de $link"
}

$pkg = Get-Item $OutPath
Write-Host ""
Write-Host "Pronto: $($pkg.FullName) ($([math]::Round($pkg.Length / 1KB, 1)) KB)"
Write-Host "É esse arquivo que sobe no Roku Developer Dashboard (Streaming Store)."
Write-Host "Guarde a senha do genkey: ela é pedida em toda atualização do canal."

if (-not $KeepInstalled) {
    Write-Host "Obs.: o canal também ficou instalado na TV, em modo desenvolvedor."
}
