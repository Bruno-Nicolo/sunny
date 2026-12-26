import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { textPdf } from './fixtures/pdf.mjs'

const run = promisify(execFile)
const electron = (await import('electron')).default
const startSunny = () => createRequire(import.meta.url)('../out/main/index.js')
const secondPdf = 'Second PDF.pdf'

if (!process.versions.electron) {
  const root = await mkdtemp(join(tmpdir(), 'sunny-open-'))
  try {
    const firstPdf = join(root, 'First PDF.PDF')
    await Promise.all([writeFile(firstPdf, textPdf), writeFile(join(root, secondPdf), textPdf)])
    const env = { ...process.env, SUNNY_TEST_APP_DATA: root }
    delete env.ELECTRON_RUN_AS_NODE
    const { stdout } = await run(electron, [import.meta.filename, pathToFileURL(firstPdf).href], {
      env,
      timeout: 30000
    })
    console.log(stdout.trim())
  } finally {
    await rm(root, { force: true, recursive: true, maxRetries: 5 })
  }
} else {
  const { app } = electron
  const root = process.env.SUNNY_TEST_APP_DATA
  app.setPath('appData', root)
  app.setPath('downloads', root)
  if (process.env.SUNNY_TEST_SECOND_INSTANCE) {
    startSunny()
  } else {
    void testOpenFiles(app, root)
  }
}

async function testOpenFiles(app, root) {
  const ready = new Promise((resolve) => {
    app.once('browser-window-created', (_event, window) => {
      window.webContents.once('did-finish-load', () => resolve(window))
    })
  })
  try {
    startSunny()
    const window = await ready
    await waitForPdf(window, basename(fileURLToPath(process.argv[2])))
    await run(process.execPath, [import.meta.filename, secondPdf], {
      cwd: root,
      env: { ...process.env, SUNNY_TEST_SECOND_INSTANCE: '1' },
      timeout: 10000
    })
    await waitForPdf(window, secondPdf)
    console.log('PASS: Sunny opens PDFs on launch and resolves paths from a second instance')
    app.exit(0)
  } catch (error) {
    console.error(error)
    app.exit(1)
  }
}

async function waitForPdf(window, name) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const opened = await window.webContents.executeJavaScript(`
      document.querySelector('.document-tab[data-active="true"]')?.getAttribute('aria-label') ===
        ${JSON.stringify(name)} && !!document.querySelector('.visible .page canvas')
    `)
    if (opened) return
    await delay(50)
  }
  assert.fail(`Sunny did not display ${name}.`)
}
