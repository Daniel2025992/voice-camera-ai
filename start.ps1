# Small local server: the browser allows camera and microphone reliably on localhost
$root = $PSScriptRoot
$url = 'http://localhost:8765/'
$server = [System.Net.HttpListener]::new()
$server.Prefixes.Add($url)
$server.Start()
Start-Process $url
Write-Host "Running at $url  (close this window to stop)"
while ($server.IsListening) {
  $ctx = $server.GetContext()
  try {
    $bytes = [System.IO.File]::ReadAllBytes((Join-Path $root 'index.html'))
    $ctx.Response.ContentType = 'text/html; charset=utf-8'
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $ctx.Response.Close()
  } catch { }
}
