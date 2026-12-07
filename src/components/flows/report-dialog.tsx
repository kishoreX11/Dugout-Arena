'use client'

import { useState } from 'react'
import { Flag, Loader2 } from 'lucide-react'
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
import { Textarea } from '@/components/ui/textarea'
import { apiPost } from '@/components/flows/api'
import { REPORT_REASON_MAX } from '@shared/constants'

/**
 * Report-a-room dialog shared by the discovery surfaces (public auctions grid).
 * POSTs /api/rooms/[code]/report and toasts the outcome.
 */
export function ReportDialog({
  open,
  onOpenChange,
  code,
  roomName,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  code: string
  roomName?: string
}) {
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const trimmed = reason.trim()
  const valid = trimmed.length >= 4 && trimmed.length <= REPORT_REASON_MAX

  /** Close + reset (state is cleared here so no effect is needed). */
  function handleOpenChange(v: boolean) {
    if (!v && submitting) return
    if (!v) {
      setReason('')
      setSubmitting(false)
    }
    onOpenChange(v)
  }

  async function submit() {
    if (!valid || submitting) return
    setSubmitting(true)
    const res = await apiPost<{ reported: boolean }>(`/api/rooms/${code}/report`, { reason: trimmed })
    if (res.ok) {
      toast.success('Report sent to moderators')
      handleOpenChange(false)
    } else {
      toast.error(res.error.message)
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <Flag className="size-5 text-primary" aria-hidden="true" />
            Report this auction
          </DialogTitle>
          <DialogDescription>
            {roomName ? (
              <>
                Tell the moderators what is wrong with <strong>{roomName}</strong> ({code}).
              </>
            ) : (
              <>Tell the moderators what is wrong with room {code}.</>
            )}{' '}
            4–{REPORT_REASON_MAX} characters.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={reason}
          onChange={(e) => setReason(e.target.value.slice(0, REPORT_REASON_MAX))}
          placeholder="Abusive room name, cheating, spam in chat…"
          rows={4}
          maxLength={REPORT_REASON_MAX}
          aria-label="Reason for the report"
          disabled={submitting}
        />
        <DialogFooter className="gap-2 sm:justify-between">
          <p className="text-xs text-muted-foreground tnum" aria-live="polite">
            {trimmed.length}/{REPORT_REASON_MAX}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={!valid || submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Flag className="size-4" aria-hidden="true" />}
              Send report
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
