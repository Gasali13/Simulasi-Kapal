param([int]$Port = 5175)

$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)

$mimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.js'   = 'text/javascript; charset=utf-8'
    '.mjs'  = 'text/javascript; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
}

function Send-HttpResponse {
    param(
        [System.Net.Sockets.NetworkStream]$Stream,
        [string]$StatusLine,
        [string]$ContentType,
        [byte[]]$Body,
        [bool]$SendBody
    )

    $headerText = "HTTP/1.1 $StatusLine`r`n" +
        "Content-Type: $ContentType`r`n" +
        "Content-Length: $($Body.Length)`r`n" +
        "Cache-Control: no-cache`r`n" +
        "Connection: close`r`n`r`n"
    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($headerText)
    $Stream.Write($headerBytes, 0, $headerBytes.Length)
    if ($SendBody -and $Body.Length -gt 0) {
        $Stream.Write($Body, 0, $Body.Length)
    }
    $Stream.Flush()
}

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Port)
$listener.Start()

try {
    Write-Output "Listening on 0.0.0.0:$Port"
    Write-Output "Komputer: http://localhost:$Port/"

    $lanIps = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
        Where-Object { $_.OperationalStatus -eq 'Up' -and $_.NetworkInterfaceType -ne 'Loopback' } |
        ForEach-Object { $_.GetIPProperties().UnicastAddresses } |
        Where-Object {
            $_.Address.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and
            $_.Address.ToString() -notmatch '^(127\.|169\.254\.)'
        } |
        ForEach-Object { $_.Address.ToString() } |
        Select-Object -Unique

    foreach ($ip in $lanIps) {
        Write-Output "HP / Wi-Fi: http://${ip}:${Port}/"
        Write-Output "Mandiri HP: http://${ip}:${Port}/Arunika.html"
    }
    Write-Output "Tekan Ctrl+C untuk menghentikan server."
    [Console]::Out.Flush()

    $notFoundBytes = [System.Text.Encoding]::UTF8.GetBytes('Not found')

    while ($true) {
        while (-not $listener.Pending()) {
            Start-Sleep -Milliseconds 25
        }

        $client = $listener.AcceptTcpClient()
        $stream = $null
        $reader = $null

        try {
            $client.ReceiveTimeout = 5000
            $client.SendTimeout = 10000
            $stream = $client.GetStream()
            $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 4096, $true)

            $requestLine = $reader.ReadLine()
            if ([string]::IsNullOrWhiteSpace($requestLine)) {
                continue
            }

            while ($true) {
                $headerLine = $reader.ReadLine()
                if ($null -eq $headerLine -or $headerLine.Length -eq 0) {
                    break
                }
            }

            $parts = $requestLine.Split(' ', [System.StringSplitOptions]::RemoveEmptyEntries)
            if ($parts.Length -lt 2) {
                Send-HttpResponse -Stream $stream -StatusLine '404 Not Found' -ContentType 'text/plain; charset=utf-8' -Body $notFoundBytes -SendBody $true
                continue
            }

            $method = $parts[0].ToUpperInvariant()
            $sendBody = ($method -eq 'GET')
            if ($method -ne 'GET' -and $method -ne 'HEAD') {
                Send-HttpResponse -Stream $stream -StatusLine '404 Not Found' -ContentType 'text/plain; charset=utf-8' -Body $notFoundBytes -SendBody $false
                continue
            }

            $reqPath = ($parts[1] -split '\?', 2)[0]
            if ($reqPath -eq '/') {
                $reqPath = '/index.html'
            }

            $relPath = $reqPath.TrimStart('/').Replace('/', '\')
            $fullPath = [System.IO.Path]::GetFullPath((Join-Path $root $relPath))
            $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()

            $isSafeRoot = $fullPath.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)
            $isAllowedRoute = ($reqPath -notmatch '\.\.') -and ($reqPath -match '^/(vendor/)?[\w.-]+\.(js|mjs|html|css)$')

            if ($isSafeRoot -and $isAllowedRoute -and (Test-Path -LiteralPath $fullPath -PathType Leaf) -and $mimeTypes.ContainsKey($ext)) {
                $bytes = [System.IO.File]::ReadAllBytes($fullPath)
                Send-HttpResponse -Stream $stream -StatusLine '200 OK' -ContentType $mimeTypes[$ext] -Body $bytes -SendBody $sendBody
            } else {
                Send-HttpResponse -Stream $stream -StatusLine '404 Not Found' -ContentType 'text/plain; charset=utf-8' -Body $notFoundBytes -SendBody $sendBody
            }
        } catch {
        } finally {
            if ($null -ne $reader) { try { $reader.Dispose() } catch {} }
            if ($null -ne $stream) { try { $stream.Dispose() } catch {} }
            if ($null -ne $client) { try { $client.Close() } catch {} }
        }
    }
} finally {
    $listener.Stop()
}
