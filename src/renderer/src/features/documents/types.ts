import type { OpenedPdf } from '../../../../shared/contracts'
import type { ViewerSnapshot } from '@/features/pdf/types'

export type TabFile =
  OpenedPdf | (Pick<OpenedPdf, 'path' | 'name' | 'directoryPath'> & { source: null })

export type Tab = TabFile & {
  id: string
  pageDraft: boolean
  dirty: boolean
  unavailable: boolean
  error: string | null
  view: ViewerSnapshot
}

export type CloseRequest = { type: 'tab'; id: string } | { type: 'window' } | null
