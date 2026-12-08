# Local dev server. Default: only this PC (http://localhost:8080/).
# To test on your phone over Wi-Fi, run:  .\server.ps1 -Lan   (needs admin; anyone on the
# same Wi-Fi can then open the site, so stop the server when you're done).
param(
    [switch]$Lan,
    [string]$LanIp = "192.168.0.55",
    [int]$Port = 8080
)

$port = $Port
$root = [System.IO.Path]::GetFullPath($(if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }))
$rootPrefix = $root.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
if ($Lan) { $listener.Prefixes.Add("http://${LanIp}:$port/") }
try {
    $listener.Start()
} catch {
    Write-Host "Binding to $LanIp needs admin rights, falling back to localhost only."
    $listener = New-Object System.Net.HttpListener
    $listener.Prefixes.Add("http://localhost:$port/")
    $listener.Start()
}

if ($Lan) { Write-Host "Local dev server running at http://localhost:$port/ and http://${LanIp}:$port/" }
else { Write-Host "Local dev server running at http://localhost:$port/ (this PC only)" }

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css"
    ".js"   = "application/javascript"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".jpeg" = "image/jpeg"
    ".webp" = "image/webp"
    ".ico"  = "image/x-icon"
    ".json" = "application/json"
    ".xml"  = "application/xml"
    ".woff2"= "font/woff2"
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        $urlPath = $request.Url.LocalPath.TrimStart('/')
        if ([string]::IsNullOrEmpty($urlPath)) {
            $urlPath = "index.html"
        }

        $localPath = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $urlPath.Replace('/', [System.IO.Path]::DirectorySeparatorChar)))

        # Never serve files outside the site folder, or hidden ones like .git / .env
        $blocked = (-not $localPath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) -or
                   ($urlPath -split '/' | Where-Object { $_.StartsWith('.') })
        if ($blocked) {
            $response.StatusCode = 404
            $response.Close()
            continue
        }

        if ((Test-Path $localPath -PathType Container)) {
            $localPath = [System.IO.Path]::Combine($localPath, "index.html")
        }

        if (Test-Path $localPath -PathType Leaf) {
            $ext = [System.IO.Path]::GetExtension($localPath).ToLower()
            if ($mimeTypes.ContainsKey($ext)) {
                $response.ContentType = $mimeTypes[$ext]
            } else {
                $response.ContentType = "application/octet-stream"
            }

            $bytes = [System.IO.File]::ReadAllBytes($localPath)
            $response.ContentLength64 = $bytes.Length
            $response.AddHeader("Cache-Control", "no-cache, no-store, must-revalidate")
            $response.AddHeader("Pragma", "no-cache")
            $response.AddHeader("Expires", "0")
            
            if ($request.HttpMethod -ne "HEAD") {
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            }
        } else {
            $response.StatusCode = 404
            $buffer = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $response.ContentLength64 = $buffer.Length
            if ($request.HttpMethod -ne "HEAD") {
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            }
        }

        $response.Close()
    }
} finally {
    $listener.Stop()
}
