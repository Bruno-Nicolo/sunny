import electron from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

if (process.versions.electron) {
  const { app } = electron
  app.setPath('appData', process.env.PROFILE)
  app.setPath('downloads', process.env.PROFILE)
  app.setPath('userData', path.join(process.env.PROFILE, 'Sunny Development'))
  const elapsed = () => Date.now() - Number(process.env.START)
  const entry = elapsed()
  let ready
  app.once('ready', () => {
    ready = elapsed()
  })
  app.once('browser-window-created', (_, win) => {
    const created = elapsed()
    const shown = new Promise((resolve) => win.once('show', () => resolve(elapsed())))
    win.webContents.once('did-finish-load', async () => {
      const count = Number(process.env.TABS)
      const selector = count ? '.visible .page canvas' : '#welcome-downloads'
      await win.webContents.executeJavaScript(`new Promise(resolve => {
        function check() {
          if (document.querySelectorAll('.document-tab').length === ${count} &&
              document.querySelector('${selector}') && !document.body.innerText.includes('Opening document'))
            requestAnimationFrame(() => resolve(true))
          else requestAnimationFrame(check)
        }
        requestAnimationFrame(check)
      })`)
      console.log('RESULT', JSON.stringify([entry, ready, created, await shown, elapsed()]))
      app.exit()
    })
  })
  createRequire(import.meta.url)(app.isPackaged ? './index.js' : '../out/main/index.js')
} else {
  delete process.env.ELECTRON_RUN_AS_NODE
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sunny-start-'))
  try {
    const { createPdf, textPdf } = await import('./fixtures/pdf.mjs')
    const packaged = process.argv.includes('--mac')
    const executable = packaged ? packageMac(root) : electron
    const large = imagePdf(createPdf)
    for (const [count, pdf] of [
      [0, textPdf],
      [1, textPdf],
      [8, textPdf],
      [20, textPdf],
      [50, textPdf],
      [100, textPdf],
      [1, large],
      [8, large]
    ]) {
      const tabs = Array.from({ length: count }, (_, i) => {
        const file = path.join(root, i + '.pdf')
        fs.writeFileSync(file, pdf)
        return { path: file, page: 1, scale: 'page-fit', scrollTop: 0 }
      })
      const runs = []
      // Discard one warm-up launch per scenario. Each launch has its own profile.
      for (let i = 0; i <= 7; i++) {
        const profile = fs.mkdtempSync(path.join(root, 'profile-'))
        const userData = path.join(profile, 'Sunny Development')
        fs.mkdirSync(userData)
        fs.writeFileSync(
          path.join(userData, 'session.json'),
          JSON.stringify({ tabs, activePath: tabs.at(-1)?.path })
        )
        const result = spawnSync(executable, packaged ? [] : [import.meta.filename], {
          env: {
            ...process.env,
            PROFILE: profile,
            TABS: String(count),
            START: String(Date.now())
          },
          encoding: 'utf8',
          timeout: 15000,
          killSignal: 'SIGKILL'
        })
        const match = result.stdout.match(/RESULT (.*)/)
        if (result.error) throw result.error
        if (!match || result.status !== 0) throw new Error(result.stderr + result.stdout)
        if (i) runs.push(JSON.parse(match[1]))
        fs.rmSync(profile, { recursive: true, force: true })
      }
      console.log(
        count,
        'x',
        pdf.length,
        'bytes, median ms (entry, ready, created, shown, content)',
        runs[0].map(
          (_, i) => runs.map((row) => row[i]).sort((a, b) => a - b)[Math.floor(runs.length / 2)]
        ),
        runs.map((row) => row.at(-1))
      )
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

// Eight pages with a separate 3 MiB uncompressed RGB image per page.
function imagePdf(createPdf) {
  const pages = Array.from({ length: 8 }, (_, i) => 4 + i * 2)
  const content = 'q 512 0 0 512 0 0 cm /Im Do Q'
  return createPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((n) => n + ' 0 R').join(' ')}] /Count 8 >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ...pages.flatMap((n) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 512 512] /Resources << /XObject << /Im ${n + 1} 0 R >> >> /Contents 3 0 R >>`,
      `<< /Type /XObject /Subtype /Image /Width 1024 /Height 1024 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 3145728 >>\nstream\n${'ABC'.repeat(1024 * 1024)}\nendstream`
    ])
  ])
}

// Use a temporary entry point so released builds never contain benchmark hooks.
function packageMac(root) {
  const entry = 'out/main/startup.mjs'
  fs.copyFileSync(import.meta.filename, entry, fs.constants.COPYFILE_EXCL)
  try {
    execFileSync(
      'electron-builder',
      [
        '--dir',
        '-c.directories.output=' + root,
        '-c.extraMetadata.main=' + entry,
        '-c.mac.identity=null'
      ],
      { stdio: 'inherit', env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' } }
    )
  } finally {
    fs.unlinkSync(entry)
  }
  const folder = process.arch === 'arm64' ? 'mac-arm64' : 'mac'
  return path.join(root, folder, 'Sunny.app/Contents/MacOS/Sunny')
}
