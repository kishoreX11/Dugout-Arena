'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Eye, MessageSquare, Send } from 'lucide-react'
import type { RoomSnapshotDTO } from '@shared/types'
import { FranchiseCrest } from '@/components/franchise-crest'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export const ChatPanel = memo(function ChatPanel({
  snapshot,
  onSend,
}: {
  snapshot: RoomSnapshotDTO
  onSend: (text: string) => Promise<unknown>
}) {
  const { chat, participants, franchises, myParticipantId, room } = snapshot
  const rule = room.ruleProfile
  const me = participants.find((p) => p.id === myParticipantId) ?? null
  const isSpectator = me?.role === 'SPECTATOR' || !me
  const canChat = !!me && (!isSpectator || rule.spectatorChat)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    const el = listRef.current
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight
  }, [chat.length])

  function onScroll() {
    const el = listRef.current
    if (!el) return
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  }

  async function send() {
    const text = draft.trim()
    if (!text || sending) return
    setSending(true)
    setDraft('')
    await onSend(text)
    setSending(false)
  }

  const franchiseById = useMemo(() => new Map(franchises.map((f) => [f.id, f])), [franchises])

  return (
    <section aria-label="Room chat" className="rounded-2xl border bg-card flex flex-col min-h-0">
      <div className="flex items-center gap-2 p-4 pb-2.5 border-b border-border/70">
        <MessageSquare className="size-4 text-primary" />
        <h3 className="font-display font-semibold">Room chat</h3>
        <span className="ml-auto text-xs text-muted-foreground tnum">{chat.length}</span>
      </div>

      <div
        ref={listRef}
        onScroll={onScroll}
        className="flex-1 overflow-y-auto scroll-thin px-4 py-3 space-y-2.5 min-h-0 max-h-[30vh] lg:max-h-none"
        aria-live="polite"
      >
        {chat.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-6">
            {room.status === 'LOBBY' ? 'Say hello before the gavel drops…' : 'Table talk lands here.'}
          </p>
        )}
        {chat.map((m) => {
          const f = m.franchiseId ? franchiseById.get(m.franchiseId) : null
          const mine = m.participantId === myParticipantId
          return (
            <motion.div
              key={m.id}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className={cn('flex gap-2.5 rounded-lg -ml-1.5 pl-1.5', mine && 'border-l-2 border-primary/60')}
            >
              {f ? (
                <FranchiseCrest franchise={f} size="sm" className="mt-0.5" />
              ) : (
                <span className={cn('grid size-7 shrink-0 place-items-center rounded-full', mine ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground')}>
                  <span className="text-[0.625rem] font-bold font-display">{m.participantName.slice(0, 2).toUpperCase()}</span>
                </span>
              )}
              <p className="min-w-0 text-sm leading-snug">
                <span className={cn('font-semibold', mine && 'text-primary')}>
                  {m.participantName}
                  {m.participantRole === 'SPECTATOR' && <span className="ml-1 text-xs font-normal text-muted-foreground">(spectator)</span>}
                </span>{' '}
                <span className="text-muted-foreground text-xs tnum">
                  {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <br />
                <span className="break-words">{m.text}</span>
              </p>
            </motion.div>
          )
        })}
      </div>

      <div className="p-3 border-t border-border/70">
        {canChat ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void send()
            }}
          >
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Talk your talk…"
              maxLength={240}
              disabled={sending}
              aria-label="Chat message"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void send()
                }
              }}
            />
            <Button type="submit" size="icon" disabled={!draft.trim() || sending} aria-label="Send message">
              <Send className="size-4" />
            </Button>
          </form>
        ) : (
          <p className="inline-flex items-center gap-2 text-xs text-muted-foreground px-1 py-2">
            <Eye className="size-3.5" /> {me ? 'Spectator chat is off in this room' : 'Join the room to chat'}
          </p>
        )}
      </div>
    </section>
  )
})
