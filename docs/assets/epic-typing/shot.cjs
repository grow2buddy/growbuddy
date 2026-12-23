const { app, BrowserWindow } = require('electron')
const fs = require('fs')

app.disableHardwareAcceleration()
app.commandLine.appendSwitch('force-device-scale-factor', '1.5')

const OUT = 'C:\\Temp\\proto\\out'
const PAGE = 'file:///C:/Temp/proto/proto.html'
const FRAMES = [1, 2, 3, 4, 5, 6, 7]

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    useContentSize: true,
    show: false,
    frame: false,
    backgroundColor: '#fff7ec',
    webPreferences: { offscreen: true, zoomFactor: 1 }
  })

  for (const i of FRAMES) {
    await win.loadURL(`${PAGE}#f${i}`)
    await wait(900)
    const image = await win.webContents.capturePage()
    fs.writeFileSync(`${OUT}\\f${i}.png`, image.toPNG())
    console.log(`frame ${i}`, JSON.stringify(image.getSize()), fs.statSync(`${OUT}\\f${i}.png`).size)
  }

  app.exit(0)
})
