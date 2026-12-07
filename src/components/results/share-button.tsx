'use client'

import { useState } from 'react'
import { Check, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

/** Copy text with a fallback for browsers without the async clipboard API. */
function copyText(text: string): boolean {
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}

/**
 * "Share results" — copies the current page URL so the squad table can be
 * pasted into a group chat. The results page is fully server-rendered, so this
 * is deliberately the only interactive bit.
 */
export function ShareResultsButton({ roomName }: { roomName: string }) {
  const [copied, setCopied] = useState(false)

  async function share() {
    const url = window.location.href
    let ok = false
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok) ok = copyText(url)

    if (ok) {
      setCopied(true)
      toast.success('Results link copied — paste it in the group chat')
      window.setTimeout(() => setCopied(false), 2000)
    } else {
      toast.error('Could not copy the link — copy it from the address bar instead')
    }
  }

  return (
    <Button onClick={() => void share()} aria-label={`Share the results of ${roomName}`}>
      {copied ? (
        <Check className="size-4" aria-hidden="true" />
      ) : (
        <Share2 className="size-4" aria-hidden="true" />
      )}
      {copied ? 'Copied' : 'Share results'}
    </Button>
  )
}
