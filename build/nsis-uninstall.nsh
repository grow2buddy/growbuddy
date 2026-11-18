; 卸载时清理开机自启（electron-builder 默认只删除快捷方式，不会清理 Run 项）
; 安装程序默认按当前用户安装，登录启动项写在 HKCU
!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "GrowBuddy"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "GrowBuddy"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "BaobeiKuaiZhangDa"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "BaobeiKuaiZhangDa"
!macroend

; 固定安装目录到 D:\GrowBuddy
; 说明：NSIS 会把命令行 /D= 参数自行消费（GetParameters 中不可见），
; 因此这里无条件覆盖 $INSTDIR，安装目录不可更改。
!macro customInit
  StrCpy $INSTDIR "D:\GrowBuddy"
!macroend
