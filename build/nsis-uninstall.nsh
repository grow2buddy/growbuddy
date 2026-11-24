; 卸载时清理开机自启（electron-builder 默认只删除快捷方式，不会清理 Run 项）
; 安装程序默认按当前用户安装，登录启动项写在 HKCU
!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "GrowBuddy"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "GrowBuddy"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "BaobeiKuaiZhangDa"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "BaobeiKuaiZhangDa"
  ; 清理摄像头 / 电视投屏的防火墙规则。
  ; 这里刻意不使用 runas 提权：卸载（以及升级时自动调用旧版卸载器）都会触发 UAC，
  ; 一旦家长拒绝或没注意到弹窗，卸载流程就会被卡住。
  ; 卸载器以当前用户权限运行，无管理员权限时 netsh 会静默失败；
  ; 规则对已卸载的应用没有实际影响（go2rtc 规则绑定程序路径、投屏端口无监听），
  ; 重装后规则依然可复用。
  nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall delete rule name="GrowBuddy go2rtc"'
  Pop $0
  nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall delete rule name="GrowBuddy TV Cast"'
  Pop $0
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
