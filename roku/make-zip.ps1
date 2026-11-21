# Empacota o canal Roku em um .zip aceito pelo instalador da TV.
#
# IMPORTANTE: o instalador da Roku (porta 80 /plugin_install) exige que os
# nomes das entradas do zip usem barra NORMAL ("components/MainView.brs").
# O ZipFile.CreateFromDirectory do .NET Framework (Windows) grava barra
# INVERTIDA ("components\MainView.brs") e faz a pagina de upload travar em
# uma tela vazia. Por isso o pacote e montado com o tar.exe do Windows,
# que sempre grava caminhos no formato UNIX.
#
# Uso:  powershell -ExecutionPolicy Bypass -File roku\make-zip.ps1

$ErrorActionPreference = "Stop"
if (Get-Variable PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
  $PSNativeCommandUseErrorActionPreference = $false
}

$root = $PSScriptRoot
$output = Join-Path $root "nox-player-roku.zip"
$stage = Join-Path $env:TEMP "nox-roku-stage"

Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $stage | Out-Null

Copy-Item (Join-Path $root "manifest") $stage -Force
foreach ($dir in @("components", "images", "source")) {
  robocopy (Join-Path $root $dir) (Join-Path $stage $dir) /E /NFL /NDL /NJH /NJS /NP | Out-Null
}

Remove-Item $output -Force -ErrorAction SilentlyContinue

# Lista apenas arquivos (sem entradas de diretorio) e sempre com barra normal.
$files = @("manifest")
foreach ($dir in @("components", "images", "source")) {
  $files += Get-ChildItem (Join-Path $stage $dir) -Recurse -File |
    ForEach-Object { $_.FullName.Substring($stage.Length + 1).Replace("\", "/") }
}
& tar.exe -a -c -f $output -C $stage @files
if ($LASTEXITCODE -ne 0) { throw "tar.exe falhou ao criar o pacote (codigo $LASTEXITCODE)." }

# Verificacao: nenhuma entrada pode conter barra invertida.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($output)
$bad = @($zip.Entries | Where-Object { $_.FullName -match "\\" })
$count = $zip.Entries.Count
$zip.Dispose()
Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue

if ($bad.Count -gt 0) {
  throw "Pacote invalido: $($bad.Count) entrada(s) com barra invertida."
}

$size = [math]::Round((Get-Item $output).Length / 1KB, 1)
Write-Output "OK: nox-player-roku.zip ($count entradas, $size KB, separadores UNIX)"
