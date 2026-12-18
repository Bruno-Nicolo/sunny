import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import electron from 'electron'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createPdf } from './fixtures/pdf.mjs'

const { app, BrowserWindow, dialog, Menu } = electron
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sunny-notes-'))
const source = path.join(temp, 'source.pdf')
const copy = path.join(temp, 'annotated.pdf')
const appearance = '1 0 1 rg 0 0 22 22 re f'
const original = createPdf([
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> /Contents 4 0 R /Annots [5 0 R 6 0 R] >>',
  '<< /Length 0 >>\nstream\n\nendstream',
  '<< /Type /Annot /Subtype /Text /F 28 /Rect [48 650 70 672] /Contents (Existing note) /AP << /N 7 0 R >> /Popup 6 0 R >>',
  '<< /Type /Annot /Subtype /Popup /Rect [70 650 170 700] /Parent 5 0 R >>',
  `<< /Type /XObject /Subtype /Form /BBox [0 0 22 22] /Length ${appearance.length} >>\nstream\n${appearance}\nendstream`
])
fs.writeFileSync(source, original)
app.setPath('appData', temp)
createRequire(import.meta.url)('../out/main/index.js')
const open = (file) => app.emit('open-file', { preventDefault: () => undefined }, file)
open(source)

async function annotations(file) {
  const task = getDocument({ data: new Uint8Array(fs.readFileSync(file)) })
  try {
    const pdf = await task.promise
    return await (await pdf.getPage(1)).getAnnotations()
  } finally {
    await task.destroy()
  }
}

async function run() {
  await app.whenReady()
  const [win] = BrowserWindow.getAllWindows()
  const evaluate = (code) =>
    win.webContents.executeJavaScript(typeof code === 'function' ? '(' + code + ')()' : code)
  async function waitFor(code) {
    const deadline = Date.now() + 15_000
    while (!(await evaluate(code))) {
      if (Date.now() > deadline) throw new Error('Timed out: ' + code)
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  }
  function command(name) {
    const item = Menu.getApplicationMenu()
      .items.flatMap((item) => item.submenu.items)
      .find((item) => item.label === name)
    assert.ok(item, name)
    item.click(undefined, win, win.webContents)
  }
  const marker = '.visible .lepisNoteEditor'
  const editor = '[data-note-editor][data-state=open]'
  const preview = '[data-note-preview]'
  const noteText = 'Prima riga\nSeconda riga 📌'
  const setText = (text) =>
    evaluate(`(() => {
    const field = document.querySelector('${editor} textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, ${JSON.stringify(text)});
    field.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  const save = () => evaluate(`document.querySelector('${editor} button[type=submit]').click()`)
  const clickEditorButton = (label) =>
    evaluate(
      `[...document.querySelectorAll('${editor} button')].find(button => button.textContent === ${JSON.stringify(label)}).click()`
    )
  async function openMarker(index = 0) {
    await evaluate(`document.querySelectorAll('${marker}')[${index}].click()`)
    await waitFor(`document.querySelector('${editor}') !== null`)
  }

  await waitFor(`document.querySelectorAll('${marker}').length === 1`)
  const zoomGeometry = await evaluate(() => {
    const button = document.querySelector('.visible .lepisNoteEditor')
    const page = button.closest('.page')
    const container = page.closest('.pdf-viewer-container')
    function geometry() {
      const bounds = button.getBoundingClientRect()
      const layer = button.parentElement.getBoundingClientRect()
      return {
        scale: layer.width,
        offset: [(bounds.left - layer.left) / layer.width, (bounds.top - layer.top) / layer.height],
        size: [bounds.width / layer.width, bounds.height / layer.height]
      }
    }
    const before = geometry()
    const samples = [-100, -100, 100, 100].map((deltaY) => {
      const { x, y, width, height } = container.getBoundingClientRect()
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY,
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
          clientX: x + width / 2,
          clientY: y + height / 2
        })
      )
      return geometry()
    })
    return { before, samples }
  })
  assert.ok(zoomGeometry.samples[0].scale > zoomGeometry.before.scale, 'Pinch must zoom the page')
  for (const sample of zoomGeometry.samples) {
    for (const property of ['offset', 'size']) {
      const expected = zoomGeometry.before[property]
      assert.ok(
        sample[property].every((value, axis) => Math.abs(value - expected[axis]) < 0.002),
        `Note ${property} changed relative to the page during zoom: ${sample[property]} vs ${expected}`
      )
    }
  }
  const pointAt = (event) =>
    evaluate(
      `document.querySelector('${marker}').dispatchEvent(new PointerEvent('${event}', { pointerType: 'mouse', bubbles: true }))`
    )
  await pointAt('pointerover')
  await waitFor(`document.querySelector('${preview}')?.textContent === 'Existing note'`)
  await pointAt('pointerout')
  await waitFor(`document.querySelector('${preview}') === null`)
  assert.equal(
    await evaluate(
      `getComputedStyle(document.querySelector('${marker} span')).maskImage.startsWith('url(')`
    ),
    true
  )
  await evaluate(`document.querySelector('[aria-label="Add note"]').click()`)
  await waitFor(`document.querySelector('.visible .noteEditing')`)
  async function place() {
    await evaluate(() => {
      const bounds = document.querySelector('.visible .noteEditing').getBoundingClientRect()
      const clientX = bounds.left + bounds.width / 2
      const clientY = bounds.top + bounds.height / 2
      const target = document.elementFromPoint(clientX, clientY)
      if (!target.matches('.lepisAnnotationBackground'))
        throw new Error('Note tool did not reach page')
      target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX, clientY }))
    })
    await waitFor(`document.querySelector('${editor}') !== null`)
  }
  await place()
  assert.equal(
    await evaluate(`document.querySelector('${editor} button[type=submit]').disabled`),
    true
  )
  await clickEditorButton('Cancel')
  await waitFor(`document.querySelector('${editor}') === null`)
  assert.equal(await evaluate(`document.querySelectorAll('${marker}').length`), 1)
  await place()
  await setText(noteText)
  await save()
  await waitFor(`document.querySelectorAll('${marker}').length === 2`)
  await openMarker()
  assert.equal(
    await evaluate(`document.querySelector('${editor} textarea').value`),
    'Existing note'
  )
  await setText('Updated note')
  await save()
  await pointAt('pointerover')
  await waitFor(`document.querySelector('${preview}')?.textContent === 'Updated note'`)
  await openMarker()
  assert.equal(await evaluate(`document.querySelector('${preview}') === null`), true)
  await clickEditorButton('Cancel')

  const stockPixel = () => {
    const canvas = document.querySelector('#pdf-print canvas')
    const scale = 150 / 72
    return [...canvas.getContext('2d').getImageData(59 * scale, (792 - 661) * scale, 1, 1).data]
  }
  await evaluate(`window.print = () => {
    window.printedNotePixel = (${stockPixel})();
    window.dispatchEvent(new Event('afterprint'));
  }; void 0`)
  command('Print…')
  await waitFor('window.printedNotePixel && !document.querySelector("#pdf-print")')
  assert.deepEqual(await evaluate('window.printedNotePixel'), [255, 255, 255, 255])
  const printToPDF = win.webContents.printToPDF.bind(win.webContents)
  let flatPixel
  win.webContents.printToPDF = async (options) => {
    flatPixel = await evaluate(stockPixel)
    return printToPDF(options)
  }
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: path.join(temp, 'flat.pdf') })
  command('Export Flattened PDF…')
  await waitFor('document.body.textContent.includes("Flattened PDF exported.")')
  assert.deepEqual(flatPixel, [255, 255, 255, 255])

  const left = () => evaluate(`document.querySelector('${marker}').style.left`)
  const initialLeft = await left()
  await evaluate(`(() => {
    const button = document.querySelector('${marker}');
    const { left, top, width, height } = button.getBoundingClientRect();
    const pointer = { bubbles: true, pointerId: 1, clientX: left + width/2, clientY: top + height/2 };
    button.dispatchEvent(new PointerEvent('pointerdown', pointer));
    pointer.clientX += 50;
    window.dispatchEvent(new PointerEvent('pointermove', pointer));
    window.dispatchEvent(new PointerEvent('pointerup', pointer));
  })()`)
  const movedLeft = await left()
  assert.notEqual(movedLeft, initialLeft)
  assert.equal(await evaluate(`document.querySelector('${editor}') === null`), true)
  command('Undo')
  await waitFor(`document.querySelector('${marker}').style.left === '${initialLeft}'`)
  command('Redo')
  await waitFor(`document.querySelector('${marker}').style.left === '${movedLeft}'`)

  dialog.showSaveDialog = async () => ({ canceled: false, filePath: copy })
  command('Export With Annotations…')
  await waitFor('document.body.textContent.includes("Annotated PDF exported.")')
  assert.deepEqual(fs.readFileSync(source), Buffer.from(original))
  const saved = await annotations(copy)
  assert.deepEqual(saved.map(({ subtype }) => subtype).sort(), ['Popup', 'Text', 'Text'])
  const [updated, added] = saved.filter(({ subtype }) => subtype === 'Text')
  assert.equal(updated.contentsObj.str, 'Updated note')
  assert.ok(updated.rect[0] > 48)
  assert.equal(updated.popupRef, saved.find(({ subtype }) => subtype === 'Popup').id)
  assert.equal(added.contentsObj.str, noteText)

  open(copy)
  await waitFor(
    `document.querySelector('[aria-label="annotated.pdf"][data-active=true]') && document.querySelectorAll('${marker}').length === 2`
  )
  await openMarker(1)
  assert.equal(await evaluate(`document.querySelector('${editor} textarea').value`), noteText)
  await clickEditorButton('Delete')
  await waitFor(`document.querySelectorAll('${marker}').length === 1`)
  await openMarker()
  await clickEditorButton('Delete')
  await waitFor(`document.querySelectorAll('${marker}').length === 0`)
  command('Save')
  await waitFor(`!document.querySelector('[aria-label="annotated.pdf"] > .bg-foreground')`)
  assert.deepEqual(await annotations(copy), [])
  console.log('Notes can be created, edited, moved, exported, reopened and deleted.')
}

function finish(code) {
  fs.rmSync(temp, { recursive: true, force: true })
  app.exit(code)
}

run().then(
  () => finish(0),
  (error) => {
    console.error(error)
    finish(1)
  }
)
