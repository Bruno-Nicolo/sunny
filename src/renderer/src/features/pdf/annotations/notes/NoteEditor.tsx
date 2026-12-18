import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import type { NoteAnnotation } from '../model'

export type NoteEditorRequest = {
  note: NoteAnnotation
  close(): void
  save(text: string): void
  remove?(): void
  restoreFocus(): void
}

export function NoteEditor({
  note,
  close,
  save,
  remove,
  restoreFocus
}: NoteEditorRequest): React.JSX.Element {
  const [text, setText] = useState(note.text)

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        data-note-editor
        data-local-escape
        aria-describedby={undefined}
        showCloseButton={false}
        onPointerDownOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          restoreFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{remove ? 'Edit note' : 'Add note'}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!text.trim()) return
            save(text)
          }}
        >
          <Textarea
            aria-label="Note"
            className="max-h-64"
            rows={5}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <DialogFooter>
            {remove && (
              <Button type="button" variant="destructive" className="sm:mr-auto" onClick={remove}>
                Delete
              </Button>
            )}
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!text.trim()}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
