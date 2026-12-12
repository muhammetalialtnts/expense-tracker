import { Copy } from 'lucide-react'
import { useId } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useMessages } from '@/i18n/language-context'

interface InviteLinkDialogProps {
  link: string
  onOpenChange: (open: boolean) => void
}

/** Shows a new invite link once. The field can be selected by hand in case copying fails. */
export function InviteLinkDialog({ link, onOpenChange }: InviteLinkDialogProps) {
  const text = useMessages().households.invites
  const inputId = useId()

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      toast.success(text.copied)
    } catch {
      toast.error(text.copyFailed)
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{text.linkTitle}</DialogTitle>
          <DialogDescription>{text.linkDescription}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor={inputId}>{text.linkLabel}</FieldLabel>
          <div className="flex gap-2">
            <Input
              id={inputId}
              readOnly
              value={link}
              onFocus={(event) => {
                event.target.select()
              }}
            />
            <Button type="button" variant="outline" onClick={() => void copy()}>
              <Copy aria-hidden />
              {text.copy}
            </Button>
          </div>
        </Field>
        <p className="text-sm text-muted-foreground">{text.linkOnlyNow}</p>
        <DialogFooter>
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false)
            }}
          >
            {text.done}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
