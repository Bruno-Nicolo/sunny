import { app, BrowserWindow, ipcMain, protocol, type WebContents } from 'electron'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { registerIpc } from './ipc'
import { createPdfResponse, releaseAllPdfSources } from './pdf-sources'
import { createMenu } from './menu'
import { createWindow, getMainWindow, sendToRenderer } from './window'
import icon from '../../resources/icon.png?asset'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'lepis-pdf',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
])

const pendingFiles: string[] = []
let openListener: WebContents | undefined

function queueOpenFiles(paths: string[]): void {
  pendingFiles.push(...paths)
  if (openListener && openListener === getMainWindow()?.webContents) {
    for (const path of pendingFiles.splice(0)) sendToRenderer('file:open-requested', path)
  }
}

function openCommandLineFiles(argv: string[], cwd: string): void {
  const paths = argv.slice(process.defaultApp ? 2 : 1).flatMap((arg) => {
    if (arg.startsWith('-')) return []
    try {
      const path = arg.startsWith('file://') ? fileURLToPath(arg) : resolve(cwd, arg)
      return extname(path).toLowerCase() === '.pdf' ? [path] : []
    } catch {
      return []
    }
  })
  queueOpenFiles(paths)
}

app.setName('Sunny')
if (!app.isPackaged) {
  app.setPath('userData', join(app.getPath('appData'), 'Sunny Development'))
}

const hasLock = app.requestSingleInstanceLock()
if (!hasLock) app.quit()

if (hasLock) openCommandLineFiles(process.argv, process.cwd())

app.on('second-instance', (_event, argv, cwd) => {
  openCommandLineFiles(argv, cwd)
  const window = getMainWindow()
  if (window?.isMinimized()) window.restore()
  window?.show()
  window?.focus()
})

app.on('open-file', (event, filePath) => {
  event.preventDefault()
  queueOpenFiles([filePath])
  if (app.isReady() && !getMainWindow()) createWindow()
})

ipcMain.on('file:open-listener-ready', (event) => {
  if (event.sender !== getMainWindow()?.webContents || event.senderFrame !== event.sender.mainFrame)
    return
  openListener = event.sender
  queueOpenFiles([])
})

app.whenReady().then(() => {
  if (process.platform === 'darwin' && !app.isPackaged) app.dock?.setIcon(icon)
  electronApp.setAppUserModelId('app.sunny.desktop')
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))
  protocol.handle('lepis-pdf', createPdfResponse)
  registerIpc()
  createMenu()
  if (!getMainWindow()) createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  openListener = undefined
  void releaseAllPdfSources()
  if (process.platform !== 'darwin') app.quit()
})
