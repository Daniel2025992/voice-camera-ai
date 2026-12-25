# Small local web server for this folder.
# The browser only allows the camera and the microphone on localhost, so the app runs through here.
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$port = 8765
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Start()
Start-Process "http://localhost:$port/"
Write-Host "Running at http://localhost:$port/  (close this window to stop)"

$types = @{
    '.html' = 'text/html; charset=utf-8'
    '.js'   = 'text/javascript; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.png'  = 'image/png'
    '.json' = 'application/json; charset=utf-8'
    '.wasm' = 'application/wasm'
}

while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    try {
        $rel = [Uri]::UnescapeDataString($ctx.Request.Url.LocalPath).TrimStart('/')
        if ($rel -eq '') { $rel = 'index.html' }
        $file = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
        if ($file.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $file -PathType Leaf)) {
            $bytes = [System.IO.File]::ReadAllBytes($file)
            $type = $types[[System.IO.Path]::GetExtension($file).ToLower()]
            if (-not $type) { $type = 'application/octet-stream' }
            $ctx.Response.ContentType = $type
            $ctx.Response.ContentLength64 = $bytes.Length
            $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $ctx.Response.StatusCode = 404
        }
    } catch { }
    finally { $ctx.Response.Close() }
}
