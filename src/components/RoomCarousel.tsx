import { Check, Lock } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { Badge } from '@/components/ui/badge'
import { useMessages } from '@/lib/i18n'
import { type Block, type Done, formatJstMinutes, type Records } from '@/lib/records'
import { itemKey, type Room, suiteNumber, type Task, workInRoom } from '@/lib/rooms'
import { cn } from '@/lib/utils'

const TASK_BADGE: Record<Task, string> = {
  door: 'bg-door-soft text-door',
  sensor: 'bg-night-soft text-night',
  np: 'bg-night-soft text-night',
}

interface RoomCardProps {
  room: Room
  done: Done | undefined
  block: Block | undefined
}

function RoomCard({ room, done, block }: RoomCardProps) {
  const t = useMessages()
  const suite = suiteNumber(room.room)
  const { index, count } = workInRoom(room)
  // Done wins over blocked: finished work stays shown as finished.
  const isBlocked = Boolean(block) && !done
  const detail = count > 1 ? `${room.type} ・ ${isBlocked ? t.allWorkStopped : t.workInRoom(index, count)}` : room.type
  return (
    <article
      className={cn(
        'flex h-full flex-col items-center justify-center gap-2 rounded-[2rem] border px-4 text-center transition-colors',
        done && 'border-done/25 bg-done-soft',
        isBlocked && 'blocked-hatch border-dashed border-foreground/25 bg-muted',
        !done && !isBlocked && 'card-lift border-foreground/[0.06] bg-card',
      )}
    >
      {isBlocked ? (
        <Badge variant="outline" className="h-9 gap-1.5 bg-background px-4 text-base">
          <Lock className="size-4" aria-hidden="true" />
          {t.statusBlocked}
        </Badge>
      ) : (
        <Badge className={cn('h-9 px-4 text-base', TASK_BADGE[room.task])}>{t.task[room.task]}</Badge>
      )}
      <p
        className={cn(
          'text-[clamp(3.25rem,10svh,5.75rem)] leading-none font-semibold tracking-tighter tabular-nums',
          isBlocked && 'text-muted-foreground',
        )}
      >
        {suite}
      </p>
      <p className="text-lg text-muted-foreground tabular-nums">
        {suite !== room.room && `（${room.room}）`} {detail}
      </p>
      {done && (
        <p className="flex items-center gap-1.5 text-lg font-semibold text-done tabular-nums">
          <Check className="size-5" aria-hidden="true" />
          {t.statusDone} {formatJstMinutes(done.doneAt)}
          <span className="font-normal">・ {done.by}</span>
        </p>
      )}
      {isBlocked && block && (
        <p className="flex flex-col items-center rounded-xl bg-background px-4 py-2">
          <span className="text-xl font-semibold">{t.blockReason(block.reason)}</span>
          <span className="text-sm text-muted-foreground tabular-nums">
            {formatJstMinutes(block.at)} ・ {block.by}
          </span>
        </p>
      )}
      {!done && !isBlocked && <p className="text-lg text-muted-foreground">{t.statusOpen}</p>}
    </article>
  )
}

interface RoomCarouselProps {
  rooms: Room[]
  records: Records
  index: number
  onIndexChange: (index: number) => void
}

/** One room per screen; swipe sideways to move between rooms. */
export function RoomCarousel({ rooms, records, index, onIndexChange }: RoomCarouselProps) {
  const t = useMessages()
  const scroller = useRef<HTMLDivElement>(null)
  const isFirstRender = useRef(true)

  // Bring the requested room into view. A no-op when the user's own swipe already put it there.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const visible = Math.round(el.scrollLeft / el.clientWidth)
    const isFirst = isFirstRender.current
    isFirstRender.current = false
    if (visible === index) return
    // Glide only to the room next door. A longer animated scroll would pass over other rooms,
    // and the "done" button must never point at a room the worker is not looking at.
    const glide =
      !isFirst && Math.abs(index - visible) === 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: index * el.clientWidth, behavior: glide ? 'smooth' : 'instant' })
  }, [index])

  const handleScroll = () => {
    const el = scroller.current
    if (!el) return
    const visible = Math.round(el.scrollLeft / el.clientWidth)
    if (visible !== index) onIndexChange(visible)
  }

  return (
    <div
      ref={scroller}
      onScroll={handleScroll}
      className="flex h-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {rooms.map((room) => (
        <section
          key={itemKey(room)}
          aria-roledescription="slide"
          aria-label={`${suiteNumber(room.room)} ${t.task[room.task]}`}
          className="h-full w-full shrink-0 snap-center snap-always px-5"
        >
          <RoomCard room={room} done={records.done[itemKey(room)]} block={records.blocks[room.room]} />
        </section>
      ))}
    </div>
  )
}
