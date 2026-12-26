export const isMac = navigator.platform.startsWith('Mac')
export const isWindows = navigator.platform.startsWith('Win')

export function primaryShortcut(key: string, shift = false): string {
  if (isMac) return shift ? `⌘⇧${key}` : `⌘${key}`
  return shift ? `Ctrl+Shift+${key}` : `Ctrl+${key}`
}
