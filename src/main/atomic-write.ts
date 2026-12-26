import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import { basename, dirname, join } from 'path'

// Replace a file using a temporary file in the same directory; the directory must exist.
export async function writeFileAtomically(
  filePath: string,
  data: string | Uint8Array,
  mode?: number
): Promise<void> {
  const tempPath = join(dirname(filePath), `.${basename(filePath)}.${randomUUID()}.tmp`)
  try {
    const handle = await fs.open(tempPath, 'wx', mode)
    try {
      await handle.writeFile(data)
      await handle.sync()
    } finally {
      await handle.close()
    }
    await fs.rename(tempPath, filePath)
  } catch (error) {
    await fs.rm(tempPath, { force: true })
    throw error
  }
}
