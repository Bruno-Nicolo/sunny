import workerSrc from 'pdfjs-dist/legacy/build/pdf.worker.mjs?worker&url'

// Read the session while React initializes, and start one worker for the first viewer.
export const startupSession = window.lepis.loadSession()
let worker: Worker | undefined
void startupSession
  .then((session) => {
    if (!session.tabs.length) return
    worker = new Worker(workerSrc, { type: 'module' })
    worker.addEventListener(
      'error',
      () => {
        worker = undefined
      },
      { once: true }
    )
    return import('../pdf/createPdfViewer')
  })
  .catch(() => {})

export function takeStartupWorker(): Worker | undefined {
  const port = worker
  worker = undefined
  return port
}
