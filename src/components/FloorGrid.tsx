import { useMessages } from '@/lib/i18n'
import { itemState, type Records } from '@/lib/records'
import { itemKey, type Room, suiteNumber, workInRoom } from '@/lib/rooms'
import { cn } from '@/lib/utils'

interface FloorGridProps {
  rooms: Room[]
  records: Records
  index: number
  onSelect: (index: number) => void
}

/** Every piece of work on the floor at a glance; tap one to jump to it. */
export function FloorGrid({ rooms, records, index, onSelect }: FloorGridProps) {
  const t = useMessages()
  const stateLabel = { done: t.statusDone, blocked: t.statusBlocked, open: t.statusOpen }
  return (
    <div className="flex h-full flex-col gap-3 px-5">
      <ul className="grid min-h-0 flex-1 grid-cols-4 content-start gap-2 overflow-y-auto p-1">
        {rooms.map((room, i) => {
          const suite = suiteNumber(room.room)
          const state = itemState(room, records)
          const isSuite = workInRoom(room).count > 1
          return (
            <li key={itemKey(room)}>
              <button
                type="button"
                aria-current={i === index}
                aria-label={`${suite} ${isSuite ? t.taskShort[room.task] : ''} ${stateLabel[state]}`}
                onClick={() => onSelect(i)}
                className={cn(
                  'flex h-16 w-full flex-col items-center justify-center rounded-xl border text-lg leading-tight font-semibold tabular-nums transition-colors active:translate-y-px',
                  state === 'done' && 'border-done/30 bg-done-soft text-done',
                  state === 'blocked' && 'blocked-hatch border-dashed border-foreground/25 bg-muted text-muted-foreground',
                  state === 'open' && (isSuite ? 'border-door/50 bg-card' : 'border-foreground/[0.08] bg-card'),
                  i === index && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
                )}
              >
                {suite}
                {isSuite && <span className="text-xs font-normal">{t.taskShort[room.task]}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="flex flex-wrap justify-center gap-x-4 text-sm text-muted-foreground">
        <span className="text-done">{t.legendDone}</span>
        <span>{t.legendBlocked}</span>
        <span className="text-door">{t.legendSuite}</span>
      </p>
    </div>
  )
}
