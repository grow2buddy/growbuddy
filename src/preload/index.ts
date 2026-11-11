import { contextBridge, ipcRenderer } from 'electron'
import type { AppData, BabyAPI, MiState, ScreenTimerEvent } from '../shared/types'

const api: BabyAPI = {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data: AppData) => ipcRenderer.invoke('data:save', data),
  setAutoLaunch: (enabled: boolean) => ipcRenderer.invoke('app:set-auto-launch', enabled),
  getAutoLaunch: () => ipcRenderer.invoke('app:get-auto-launch'),
  saveWorkImage: (dataUrl: string) => ipcRenderer.invoke('work:save-image', dataUrl),
  deleteWorkImage: (relativePath: string) => ipcRenderer.invoke('work:delete-image', relativePath),
  clearWorkImages: () => ipcRenderer.invoke('work:clear-images'),
  isPackaged: () => ipcRenderer.invoke('app:is-packaged'),
  isHiddenLaunch: () => ipcRenderer.invoke('app:is-hidden-launch'),
  onAutoLaunchChanged: (callback: (enabled: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, enabled: boolean) => callback(enabled)
    ipcRenderer.on('auto-launch:changed', listener)
    return () => ipcRenderer.removeListener('auto-launch:changed', listener)
  },
  onOpenBoard: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('tray:open-board', listener)
    return () => ipcRenderer.removeListener('tray:open-board', listener)
  },
  miGetState: () => ipcRenderer.invoke('mi:get-state'),
  miLogin: () => ipcRenderer.invoke('mi:login'),
  miLogout: () => ipcRenderer.invoke('mi:logout'),
  miListDevices: () => ipcRenderer.invoke('mi:list-devices'),
  miListAllDevices: () => ipcRenderer.invoke('mi:list-all-devices'),
  miTestSpeak: () => ipcRenderer.invoke('mi:test-speak'),
  miAnnounce: (input) => ipcRenderer.send('mi:announce', input),
  onMiStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: MiState) => callback(state)
    ipcRenderer.on('mi:state', listener)
    return () => ipcRenderer.removeListener('mi:state', listener)
  },
  onScreenTimer: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, event: ScreenTimerEvent) => callback(event)
    ipcRenderer.on('screen:timer', listener)
    return () => ipcRenderer.removeListener('screen:timer', listener)
  },
  enterDisplayMode: () => {
    ipcRenderer.send('display:enter')
    return Promise.resolve()
  },
  exitDisplayMode: () => {
    ipcRenderer.send('display:exit')
    return Promise.resolve()
  },
  quit: () => ipcRenderer.send('app:quit')
}

contextBridge.exposeInMainWorld('babyAPI', api)
