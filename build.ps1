# Builds the pages GitHub Pages serves from docs/, each one self-contained so it also works offline when saved or emailed:
#   docs/index.html  - PDF Merger: src/app.html with the vendor libraries inlined
#   docs/renew.html  - a short notice that the renewal page is off (src/renew.html is no longer published)
# Usage:  powershell -ExecutionPolicy Bypass -File build.ps1 [-OutDir path]
param([string]$OutDir = (Join-Path $PSScriptRoot 'docs'))
$utf8 = New-Object System.Text.UTF8Encoding($false)
$read = { param($p) [IO.File]::ReadAllText((Join-Path $PSScriptRoot $p), $utf8) }
function Write-Page($name, $html) {
  if ($html.Contains('/*@@')) { throw "A placeholder was not replaced in $name" }
  $out = Join-Path $OutDir $name
  [IO.File]::WriteAllText($out, $html, $utf8)
  "wrote $out ($([math]::Round((Get-Item -LiteralPath $out).Length / 1KB)) KB)"
}

$html = & $read 'src\app.html'
$html = $html.Replace('/*@@PDFLIB@@*/', (& $read 'vendor\pdf-lib.min.js'))
$html = $html.Replace('/*@@PDFJS@@*/', (& $read 'vendor\pdf.min.js'))
$html = $html.Replace('/*@@PDFJSWORKER@@*/', (& $read 'vendor\pdf.worker.min.js'))
Write-Page 'index.html' $html

# The public renewal page is off (Dec 2026). docs/renew.html is only a short notice: no form, no file drop, no libraries.
# src/renew.html stays in the repo: the renewal reader on the office PC reads its RGB table and form-filling code.
$off = @'
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Renewal forms page is off</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem;color:#1d2433}</style>
</head>
<body>
<h1>The renewal form page is off</h1>
<p>City Skyline Realty has turned off this renewal form page. Please do not use it.</p>
<p>The <a href="./">PDF merger on the home page</a> still works as before.</p>
</body>
</html>
'@
Write-Page 'renew.html' $off
