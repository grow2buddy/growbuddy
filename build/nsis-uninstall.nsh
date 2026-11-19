; 卸载时清理开机自启（electron-builder 默认只删除快捷方式，不会清理 Run 项）
; 安装程序默认按当前用户安装，登录启动项写在 HKCU
!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "GrowBuddy"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "GrowBuddy"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "BaobeiKuaiZhangDa"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "BaobeiKuaiZhangDa"
  ; 清理安装时为 go2rtc 添加的防火墙规则（需要提权）
  ExecShell "runas" "$SYSDIR\cmd.exe" '/c netsh advfirewall firewall delete rule name="GrowBuddy go2rtc" >nul 2>&1' SW_HIDE
!macroend

; 为内置 go2rtc 添加入站放行规则。
; 摄像头通过 UDP 从另一个源端口回包，没有放行规则时会被 Windows 防火墙丢弃，
; 表现为本地直连握手超时。防火墙配置必须管理员权限，因此安装时单独弹一次 UAC；
; 先删除同名规则再添加，保证重复安装不会累积规则。用户拒绝也不阻断安装，
; 应用内在超时错误里会提示手动放行。
!macro customInstall
  ExecShell "runas" "$SYSDIR\cmd.exe" '/c netsh advfirewall firewall delete rule name="GrowBuddy go2rtc" >nul 2>&1 & netsh advfirewall firewall add rule name="GrowBuddy go2rtc" dir=in action=allow program="$INSTDIR\resources\go2rtc\go2rtc.exe" enable=yes profile=any' SW_HIDE
!macroend

; 固定安装目录到 D:\GrowBuddy
; 说明：NSIS 会把命令行 /D= 参数自行消费（GetParameters 中不可见），
; 因此这里无条件覆盖 $INSTDIR，安装目录不可更改。
!macro customInit
  StrCpy $INSTDIR "D:\GrowBuddy"
!macroend
