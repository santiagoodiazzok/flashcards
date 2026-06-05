# start-tunnel.ps1
# Asegurar que el servidor local de Python esté corriendo en el puerto 8000
$pythonProcess = Get-Process python -ErrorAction SilentlyContinue
if (-not $pythonProcess) {
    Write-Output "Iniciando servidor local de Python en el puerto 8000..."
    Start-Process python -ArgumentList "-m http.server 8000" -NoNewWindow
} else {
    Write-Output "El servidor local de Python ya está corriendo en el puerto 8000."
}

$linkFile = "current_link.txt"
Write-Output "Iniciando túnel persistente con serveo.net..."

while ($true) {
    Write-Output "Conectando al túnel..."
    $processInfo = New-Object System.Diagnostics.ProcessStartInfo
    $processInfo.FileName = "ssh"
    $processInfo.Arguments = "-o StrictHostKeyChecking=no -o ServerAliveInterval=60 -R 80:localhost:8000 serveo.net"
    $processInfo.RedirectStandardOutput = $true
    $processInfo.RedirectStandardError = $true
    $processInfo.UseShellExecute = $false
    $processInfo.CreateNoWindow = $true

    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $processInfo
    $process.Start() | Out-Null

    # Leer la salida del proceso línea por línea para encontrar la URL asignada
    while (-not $process.HasExited) {
        $line = $process.StandardOutput.ReadLine()
        if ($null -ne $line) {
            # Registrar cualquier salida en la consola de depuración
            Write-Output "Serveo: $line"
            if ($line -match "Forwarding HTTP traffic from (https://[a-zA-Z0-9\-\.]+)") {
                $url = $Matches[1]
                Write-Output "========================================"
                Write-Output "NUEVO ENLACE PÚBLICO: $url"
                Write-Output "========================================"
                # Escribir la URL en el archivo para que el usuario la vea fácilmente
                $content = @"
Enlace público activo (compártelo con la otra persona):
$url

Nota: Este enlace se actualiza automáticamente si la conexión se cae.
Última actualización: $(Get-Date)
"@
                Set-Content -Path $linkFile -Value $content
            }
        } else {
            Start-Sleep -Milliseconds 100
        }
    }

    Write-Output "El túnel se ha desconectado. Reconectando en 5 segundos..."
    Start-Sleep -Seconds 5
}
