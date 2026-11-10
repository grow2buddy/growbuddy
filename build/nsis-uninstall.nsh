; 卸载时清理开机自启（electron-builder 默认只删除快捷方式，不会清理 Run 项）
; 安装程序默认按当前用户安装，登录启动项写在 HKCU
!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "BaobeiKuaiZhangDa"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "BaobeiKuaiZhangDa"
!macroend
