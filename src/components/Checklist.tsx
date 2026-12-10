import {
  Check,
  ChevronLeft,
  ChevronRight,
  CloudCheck,
  CloudOff,
  CloudUpload,
  LayoutGrid,
  Lock,
  LockOpen,
  type LucideIcon,
  MoonStar,
  TriangleAlert,
  Undo2,
  UserRound,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { BlockSheet } from '@/components/BlockSheet'
import { DayEndedView, DayEndSheet } from '@/components/DayEnd'
import { FloorGrid } from '@/components/FloorGrid'
import { RoomCarousel } from '@/components/RoomCarousel'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { WorkerName } from '@/components/WorkerName'
import { LangContext, type Lang, loadLang, type Messages, saveLang, useMessages } from '@/lib/i18n'
import { itemState, type Records, tally } from '@/lib/records'
import { FLOORS, type Room, ROOMS, suiteNumber, type Task } from '@/lib/rooms'
import { IS_PRACTICE_MODE, type SyncStatus, useRecords } from '@/lib/useRecords'
import { useToday } from '@/lib/useToday'
import { cn } from '@/lib/utils'
import { loadWorker, saveWorker } from '@/lib/worker'

// After a room is completed, show the result briefly, then slide to the next open room.
const ADVANCE_DELAY_MS = 350
// Taps are ignored right after completing or undoing, so a double tap cannot act on the same room
// twice or on the room the view is sliding to.
const TAP_LOCK_MS = 900
const UNDO_CONFIRM_MS = 5000

function roomsOn(floor: string): Room[] {
  return ROOMS.filter((room) => room.floor === floor)
}

function isOpen(room: Room, records: Records): boolean {
  return itemState(room, records) === 'open'
}

/** Next piece of work after `from` that can still be done, wrapping around the floor. -1 when none is left. */
function nextOpenIndex(rooms: Room[], records: Records, from: number): number {
  for (let step = 1; step < rooms.length; step++) {
    const i = (from + step) % rooms.length
    if (isOpen(rooms[i], records)) return i
  }
  return -1
}

interface FloorTabsProps {
  floor: string
  records: Records
  onSelect: (floor: string) => void
}

function FloorTabs({ floor, records, onSelect }: FloorTabsProps) {
  const t = useMessages()
  const current = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    current.current?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [floor])

  return (
    <nav
      aria-label={t.floorNav}
      className="flex shrink-0 gap-2 overflow-x-auto px-5 pt-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {FLOORS.map((f) => {
        const { open } = tally(roomsOn(f), records)
        const isCurrent = f === floor
        return (
          <button
            key={f}
            ref={isCurrent ? current : undefined}
            type="button"
            aria-current={isCurrent}
            onClick={() => onSelect(f)}
            className={cn(
              'flex h-12 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-lg font-semibold tabular-nums transition-colors active:translate-y-px',
              isCurrent ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/[0.08] bg-card',
            )}
          >
            {f}
            {open === 0 ? (
              <Check className={cn('size-4', !isCurrent && 'text-done')} aria-label={t.floorDone} />
            ) : (
              <span className="text-xs font-normal opacity-70">{t.remaining(open)}</span>
            )}
          </button>
        )
      })}
    </nav>
  )
}

interface FloorViewProps {
  floor: string
  records: Records
  mark: (room: number, task: Task, done: boolean) => void
  setBlock: (room: number, reason: string | null) => void
}

function FloorView({ floor, records, mark, setBlock }: FloorViewProps) {
  const t = useMessages()
  const rooms = roomsOn(floor)
  const [index, setIndex] = useState(() => Math.max(0, rooms.findIndex((room) => isOpen(room, records))))
  const [showGrid, setShowGrid] = useState(false)
  const [isConfirmingUndo, setIsConfirmingUndo] = useState(false)
  const [isBlockSheetOpen, setIsBlockSheetOpen] = useState(false)
  const lockedUntil = useRef(0)
  const advanceTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const current = rooms[index]
  const state = itemState(current, records)
  const floorTally = tally(rooms, records)
  const previous = rooms[index - 1]
  const next = rooms[index + 1]

  useEffect(() => {
    if (!isConfirmingUndo) return
    const timer = setTimeout(() => setIsConfirmingUndo(false), UNDO_CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [isConfirmingUndo])

  useEffect(() => () => clearTimeout(advanceTimer.current), [])

  const goTo = (i: number) => {
    // Moving by hand cancels a pending auto-advance, so the view is never pulled back.
    clearTimeout(advanceTimer.current)
    setIndex(i)
    setIsConfirmingUndo(false)
  }

  const isLocked = () => Date.now() < lockedUntil.current

  const complete = () => {
    if (isLocked()) return
    lockedUntil.current = Date.now() + TAP_LOCK_MS
    mark(current.room, current.task, true)
    const target = nextOpenIndex(rooms, records, index)
    if (target !== -1) advanceTimer.current = setTimeout(() => goTo(target), ADVANCE_DELAY_MS)
  }

  /** Undo and unblock both take two taps; afterwards the big button turns into "done" in the same spot. */
  const confirmTwice = (action: () => void) => {
    if (isLocked()) return
    if (!isConfirmingUndo) {
      setIsConfirmingUndo(true)
      return
    }
    // A third tap must not act on the button that has just taken this one's place.
    lockedUntil.current = Date.now() + TAP_LOCK_MS
    action()
    setIsConfirmingUndo(false)
  }

  const undo = () => confirmTwice(() => mark(current.room, current.task, false))
  const unblock = () => confirmTwice(() => setBlock(current.room, null))

  const block = (reason: string) => {
    setBlock(current.room, reason)
    setIsBlockSheetOpen(false)
    setIsConfirmingUndo(false)
  }

  return (
    <>
      <div className="shrink-0 px-5 pt-3">
        <p className="mb-1.5 flex items-baseline justify-between text-sm text-muted-foreground tabular-nums">
          <span>
            <span className="text-2xl font-semibold text-foreground">{floorTally.done}</span>
            {t.doneOf(floorTally.total)}
            {floorTally.blockedRooms > 0 && t.blockedRooms(floorTally.blockedRooms)}
          </span>
          {floorTally.open === 0 && <span className="font-semibold text-done">{t.floorFinished}</span>}
        </p>
        <Progress
          value={floorTally.total === 0 ? 100 : (floorTally.done / floorTally.total) * 100}
          aria-label={t.floorProgress(floor)}
          className="**:data-[slot=progress-indicator]:bg-done **:data-[slot=progress-track]:h-2 **:data-[slot=progress-track]:bg-foreground/10"
        />
      </div>

      {/* Blocking is rare, so it sits above the card, away from the big button. The row keeps its height
          when the button is hidden, so the card does not jump while swiping. */}
      <div className="grid shrink-0 grid-cols-2 gap-2 px-5 pt-3">
        <div className="col-start-2 h-20">
          {state === 'open' && !showGrid && (
            <Button
              variant="outline"
              className="h-20 w-full flex-col gap-1 rounded-2xl text-base text-muted-foreground"
              onClick={() => {
                setIsConfirmingUndo(false)
                setIsBlockSheetOpen(true)
              }}
            >
              <Lock className="size-5" aria-hidden="true" />
              {t.blockThisRoom}
            </Button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 py-3">
        {showGrid ? (
          <FloorGrid
            rooms={rooms}
            records={records}
            index={index}
            onSelect={(i) => {
              goTo(i)
              setShowGrid(false)
            }}
          />
        ) : (
          <RoomCarousel rooms={rooms} records={records} index={index} onIndexChange={goTo} />
        )}
      </div>

      <nav aria-label={t.roomNav} className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-5">
        <Button
          variant="ghost"
          className="h-12 justify-start px-2 text-lg tabular-nums"
          disabled={showGrid || !previous}
          onClick={() => goTo(index - 1)}
        >
          <ChevronLeft className="size-6" aria-label={t.previousRoom} />
          {previous && suiteNumber(previous.room)}
        </Button>
        <Button
          variant="outline"
          className="h-12 gap-2 px-4 text-base tabular-nums"
          aria-pressed={showGrid}
          onClick={() => {
            setShowGrid(!showGrid)
            setIsConfirmingUndo(false)
          }}
        >
          <LayoutGrid className="size-5" aria-hidden="true" />
          {showGrid ? t.close : t.list(index + 1, rooms.length)}
        </Button>
        <Button
          variant="ghost"
          className="h-12 justify-end px-2 text-lg tabular-nums"
          disabled={showGrid || !next}
          onClick={() => goTo(index + 1)}
        >
          {next && suiteNumber(next.room)}
          <ChevronRight className="size-6" aria-label={t.nextRoom} />
        </Button>
      </nav>

      <div className="shrink-0 px-5 pt-3">
        {state === 'done' && (
          <Button
            variant={isConfirmingUndo ? 'destructive' : 'outline'}
            className="h-20 w-full gap-2 rounded-2xl text-xl"
            disabled={showGrid}
            onClick={undo}
          >
            <Undo2 className="size-6" aria-hidden="true" />
            {isConfirmingUndo ? t.undoConfirm : t.undo}
          </Button>
        )}
        {state === 'blocked' && (
          <Button
            variant="outline"
            className={cn(
              'h-20 w-full gap-2 rounded-2xl text-xl',
              isConfirmingUndo && 'border-amber-500 bg-amber-100 text-amber-900 hover:bg-amber-100',
            )}
            disabled={showGrid}
            onClick={unblock}
          >
            <LockOpen className="size-6" aria-hidden="true" />
            {isConfirmingUndo ? t.unblockConfirm : t.unblock}
          </Button>
        )}
        {state === 'open' && (
          <Button className="h-20 w-full gap-2 rounded-2xl text-xl font-semibold" disabled={showGrid} onClick={complete}>
            <Check className="size-6" aria-hidden="true" />
            {t.complete}
          </Button>
        )}
      </div>

      {isBlockSheetOpen && (
        <BlockSheet
          roomLabel={suiteNumber(current.room)}
          onBlock={block}
          onClose={() => setIsBlockSheetOpen(false)}
        />
      )}
    </>
  )
}

const SYNC_VIEW: Record<SyncStatus, { icon: LucideIcon; text: (t: Messages) => string; className: string }> = {
  local: {
    icon: CloudOff,
    text: (t) => (IS_PRACTICE_MODE ? t.syncLocalPractice : t.syncLocal),
    className: IS_PRACTICE_MODE ? 'text-amber-700' : 'text-muted-foreground',
  },
  syncing: { icon: CloudUpload, text: (t) => t.syncing, className: 'text-muted-foreground' },
  synced: { icon: CloudCheck, text: (t) => t.synced, className: 'text-done' },
  waiting: { icon: CloudOff, text: (t) => t.syncWaiting, className: 'text-amber-700' },
  rejected: { icon: TriangleAlert, text: (t) => t.syncRejected, className: 'text-destructive' },
}

interface SyncStatusLineProps {
  status: SyncStatus
  pendingCount: number
}

function SyncStatusLine({ status, pendingCount }: SyncStatusLineProps) {
  const t = useMessages()
  const { icon: Icon, text, className } = SYNC_VIEW[status]
  return (
    <p
      role="status"
      className={cn(
        'flex shrink-0 items-center justify-center gap-1.5 px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-sm',
        className,
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      {text(t)}
      {status !== 'local' && pendingCount > 0 && t.unsent(pendingCount)}
    </p>
  )
}

interface WorkerLineProps {
  worker: string
  records: Records
  onChange: () => void
  /** Absent while the day is already over. */
  onEndDay?: () => void
}

function WorkerLine({ worker, records, onChange, onEndDay }: WorkerLineProps) {
  const t = useMessages()
  const overall = tally(ROOMS, records)
  return (
    <header className="flex shrink-0 items-center justify-between gap-2 px-5 pt-3 text-sm text-muted-foreground tabular-nums">
      <div className="flex flex-col">
        <button type="button" onClick={onChange} className="flex h-8 items-center gap-1.5 text-base text-foreground">
          <UserRound className="size-4" aria-hidden="true" />
          {worker}
          <span className="text-sm text-muted-foreground underline underline-offset-2">{t.change}</span>
        </button>
        <span className="text-xs">
          {t.overall(overall.done, overall.total)}
          {overall.blockedRooms > 0 && t.blockedRooms(overall.blockedRooms)}
        </span>
      </div>
      {onEndDay && (
        <Button
          variant="outline"
          className="h-11 gap-1.5 rounded-xl border-destructive px-3 text-sm text-destructive hover:bg-destructive/5 hover:text-destructive"
          onClick={onEndDay}
        >
          <MoonStar className="size-4" aria-hidden="true" />
          {t.endDayButton}
        </Button>
      )}
    </header>
  )
}

interface ChecklistBodyProps {
  worker: string
  onChangeWorker: () => void
}

function ChecklistBody({ worker, onChangeWorker }: ChecklistBodyProps) {
  const { records, status, pendingCount, mark, setBlock, setDayEnded } = useRecords(worker)
  const today = useToday()
  const [floor, setFloor] = useState(() => FLOORS.find((f) => tally(roomsOn(f), records).open > 0) ?? FLOORS[0])
  const [isDayEndSheetOpen, setIsDayEndSheetOpen] = useState(false)
  const dayEnd = records.dayEnds[today]

  return (
    <main className="mx-auto flex h-dvh max-w-md flex-col">
      <WorkerLine
        worker={worker}
        records={records}
        onChange={onChangeWorker}
        onEndDay={dayEnd ? undefined : () => setIsDayEndSheetOpen(true)}
      />
      {dayEnd ? (
        <DayEndedView records={records} today={today} end={dayEnd} onReopen={() => setDayEnded(today, false)} />
      ) : (
        <>
          <FloorTabs floor={floor} records={records} onSelect={setFloor} />
          <FloorView key={floor} floor={floor} records={records} mark={mark} setBlock={setBlock} />
        </>
      )}
      <SyncStatusLine status={status} pendingCount={pendingCount} />
      {isDayEndSheetOpen && !dayEnd && (
        <DayEndSheet
          records={records}
          today={today}
          onEnd={(note) => {
            setDayEnded(today, true, note)
            setIsDayEndSheetOpen(false)
          }}
          onClose={() => setIsDayEndSheetOpen(false)}
        />
      )}
    </main>
  )
}

export function Checklist() {
  const [worker, setWorker] = useState(loadWorker)
  // Phones set up before English was offered have a name but no language: they too start from the
  // language choice, with their name filled in.
  const [lang, setLang] = useState<Lang | null>(loadLang)
  const [isEditingWorker, setIsEditingWorker] = useState(false)
  const screenLang = lang ?? 'ja'

  useEffect(() => {
    document.documentElement.lang = screenLang
  }, [screenLang])

  if (!worker || !lang || isEditingWorker) {
    return (
      <WorkerName
        initial={worker}
        initialLang={lang}
        onSave={(name, chosen) => {
          saveWorker(name)
          saveLang(chosen)
          setWorker(name)
          setLang(chosen)
          setIsEditingWorker(false)
        }}
        onCancel={worker && lang ? () => setIsEditingWorker(false) : undefined}
      />
    )
  }
  return (
    <LangContext value={screenLang}>
      <ChecklistBody worker={worker} onChangeWorker={() => setIsEditingWorker(true)} />
    </LangContext>
  )
}
