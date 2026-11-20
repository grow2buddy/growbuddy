; 卸载时清理开机自启（electron-builder 默认只删除快捷方式，不会清理 Run 项）
; 安装程序默认按当前用户安装，登录启动项写在 HKCU
!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "GrowBuddy"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "GrowBuddy"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "BaobeiKuaiZhangDa"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "BaobeiKuaiZhangDa"
  ; 清理启用摄像头时添加的 go2rtc 防火墙规则（需要提权）
  ExecShell "runas" "$SYSDIR\cmd.exe" '/c netsh advfirewall firewall delete rule name="GrowBuddy go2rtc" >nul 2>&1' SW_HIDE
  ; 清理电视投屏服务的放行规则
  ExecShell "runas" "$SYSDIR\cmd.exe" '/c netsh advfirewall firewall delete rule name="GrowBuddy TV Cast" >nul 2>&1' SW_HIDE
!macroend

; 防火墙放行不再放在安装阶段，避免安装时突然弹出 UAC。
; 改为家长在「智能助手 → 摄像头」点「启用摄像头直连」时，先展示温馨提示，
; 再向系统申请一次管理员授权（见 src/main/camera/firewall.ts）。

; 固定安装目录到 D:\GrowBuddy
; 说明：NSIS 会把命令行 /D= 参数自行消费（GetParameters 中不可见），
; 因此这里无条件覆盖 $INSTDIR，安装目录不可更改。
!macro customInit
  StrCpy $INSTDIR "D:\GrowBuddy"
!macroend
