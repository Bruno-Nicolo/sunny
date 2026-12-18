import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import type { NoteAnnotation } from '../model'
import { NoteEditor, type NoteEditorRequest } from './NoteEditor'

export type NoteOverlayState =
  | ({ kind: 'editor' } & NoteEditorRequest)
  | { kind: 'preview'; note: NoteAnnotation; anchor: HTMLButtonElement; close(): void }

export function NoteOverlay({ overlay }: { overlay: NoteOverlayState }): React.JSX.Element {
  if (overlay.kind === 'editor') return <NoteEditor key={overlay.note.key} {...overlay} />

  return (
    <Popover open onOpenChange={(open) => !open && overlay.close()}>
      <PopoverAnchor virtualRef={{ current: overlay.anchor }} />
      <PopoverContent
        data-note-preview
        role="tooltip"
        side="top"
        sideOffset={6}
        collisionPadding={8}
        hideWhenDetached
        className="pointer-events-none w-max max-w-64 text-sm break-words whitespace-pre-wrap"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <p className="line-clamp-6">{overlay.note.text}</p>
      </PopoverContent>
    </Popover>
  )
}
