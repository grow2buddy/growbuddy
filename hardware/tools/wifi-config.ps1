# 给 RLCD 板子配 WiFi（走串口，把 SSID / 密码写进板子 NVS 并重启）
# 当初给已归档的 gb-rlcd 写的；同一块微雪 ESP32-S3-Touch-RLCD-4.2B，v2 板子同样适用。
#
# 用法：
#   .\wifi-config.ps1 -Ssid "我家WiFi" -Password "12345678"
#   .\wifi-config.ps1                      # 交互式输入
#   可选 -Child "哥哥" -Port COM3

param(
    [string]$Port = 'COM3',
    [string]$Ssid,
    [string]$Password,
    [string]$Child
)

if (-not $Ssid)     { $Ssid     = Read-Host 'WiFi 名称 (SSID)' }
if (-not $Password) { $Password = Read-Host 'WiFi 密码' }

try {
    $p = New-Object System.IO.Ports.SerialPort $Port, 115200, 'None', 8, 'One'
    $p.ReadTimeout = 800
    $p.Open()
} catch {
    Write-Host "打不开 $Port：$($_.Exception.Message)" -ForegroundColor Red
    Write-Host '板子开机了吗？USB 是数据线吗？arduino-cli board list 看看串口。'
    exit 1
}

Start-Sleep -Milliseconds 300
$p.DiscardInBuffer()

$p.Write("wifi $Ssid|$Password`r`n")
Start-Sleep -Seconds 1

if ($Child) {
    $p.Write("child $Child`r`n")
    Start-Sleep -Milliseconds 800
}

$end = (Get-Date).AddSeconds(3)
$sb = New-Object System.Text.StringBuilder
while ((Get-Date) -lt $end) {
    try { $s = $p.ReadExisting(); if ($s) { [void]$sb.Append($s) } } catch {}
    Start-Sleep -Milliseconds 150
}
$p.Close()

Write-Host $sb.ToString()
Write-Host '板子会自己重启，屏上右上角的链路标应该从断变成 WiFi。' -ForegroundColor Green