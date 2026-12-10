import { CircleCheckBig, MoonStar, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useMessages } from '@/lib/i18n'
import { doneOn, type DayEnd, type Records, tally } from '@/lib/records'
import { ROOMS } from '@/lib/rooms'
import { cn } from '@/lib/utils'

const REOPEN_CONFIRM_MS = 5000
const MAX_NOTE_LENGTH = 500
// Ignore taps for a moment after the screen changes, so a double tap cannot end and reopen at once.
const TAP_LOCK_MS = 900

interface DaySummaryProps {
  records: Records
  today: string
}

/** The few numbers worth a glance at the end of the day. */
function DaySummary({ records, today }: DaySummaryProps) {
  const t = useMessages()
  const overall = tally(ROOMS, records)
  const percent = overall.total === 0 ? 100 : Math.round((overall.done / overall.total) * 100)
  return (
    <dl className="grid grid-cols-2 gap-2 tabular-nums">
      <div className="rounded-xl bg-muted px-4 py-3">
        <dt className="text-sm text-muted-foreground">{t.todayDone}</dt>
        <dd className="text-3xl font-semibold">
          {doneOn(records, today)}
          <span className="ml-0.5 text-base font-normal">{t.countUnit}</span>
        </dd>
      </div>
      <div className="rounded-xl bg-muted px-4 py-3">
        <dt className="text-sm text-muted-foreground">{t.overallPercent(percent)}</dt>
        <dd className="text-3xl font-semibold">
          {overall.done}
          <span className="text-base font-normal text-muted-foreground"> / {overall.total}</span>
        </dd>
      </div>
      {overall.blockedRooms > 0 && (
        <p className="col-span-2 text-sm text-muted-foreground">{t.otherBlocked(overall.blockedRooms)}</p>
      )}
    </dl>
  )
}

interface DayEndSheetProps {
  records: Records
  today: string
  onEnd: (note: string) => void
  onClose: () => void
}

/** Asks before ending the day. One worker taps it for everyone, once everyone has finished. */
export function DayEndSheet({ records, today, onEnd, onClose }: DayEndSheetProps) {
  const t = useMessages()
  const [guideBefore, guideEmphasis, guideAfter] = t.endDayGuide
  const [note, setNote] = useState('')
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-end-title"
        className="flex w-full max-w-md flex-col gap-4 rounded-t-3xl bg-background px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="day-end-title" className="flex items-center gap-2 text-xl font-semibold">
          <MoonStar className="size-5" aria-hidden="true" />
          {t.endDayTitle(t.day(today))}
        </h2>
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-base leading-relaxed text-amber-900">
          {guideBefore}
          <span className="font-semibold">{guideEmphasis}</span>
          {guideAfter}
        </p>
        <DaySummary records={records} today={today} />
        <label className="flex flex-col gap-1.5">
          <span className="text-base font-semibold">{t.dayNoteLabel}</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={MAX_NOTE_LENGTH}
            rows={3}
            placeholder={t.dayNotePlaceholder}
            className="w-full resize-none rounded-xl border border-input bg-card px-3 py-2 text-base leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <span className="text-sm text-muted-foreground">{t.dayNoteHint}</span>
        </label>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button variant="outline" className="h-14 text-lg" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button className="h-14 text-lg" onClick={() => onEnd(note)}>
            {t.endDaySubmit}
          </Button>
        </div>
      </div>
    </div>
  )
}

interface DayEndedViewProps {
  records: Records
  today: string
  end: DayEnd
  onReopen: () => void
}

/** Shown on every phone once the day is over, until midnight or until someone takes it back. */
export function DayEndedView({ records, today, end, onReopen }: DayEndedViewProps) {
  const t = useMessages()
  const [isConfirming, setIsConfirming] = useState(false)
  const [shownAt] = useState(() => Date.now())

  useEffect(() => {
    if (!isConfirming) return
    const timer = setTimeout(() => setIsConfirming(false), REOPEN_CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [isConfirming])

  const reopen = () => {
    if (Date.now() < shownAt + TAP_LOCK_MS) return
    if (!isConfirming) {
      setIsConfirming(true)
      return
    }
    onReopen()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col px-5 pt-6">
      <div className="flex flex-1 flex-col justify-center gap-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <CircleCheckBig className="size-14 text-done" aria-hidden="true" />
          <h1 className="text-2xl font-semibold">{t.dayEndedTitle(t.day(today))}</h1>
          <p className="text-muted-foreground tabular-nums">
            {t.dayEndedBy(end.at.slice(11, 16), end.by)}
          </p>
        </div>
        <DaySummary records={records} today={today} />
        {end.note && (
          <div className="rounded-xl bg-muted px-4 py-3">
            <p className="text-sm text-muted-foreground">{t.dayNoteTitle}</p>
            <p className="text-base leading-relaxed break-words whitespace-pre-wrap">{end.note}</p>
          </div>
        )}
        <p className="text-center text-lg">{t.thanks}</p>
      </div>
      <Button
        variant="outline"
        className={cn(
          'h-16 w-full gap-2 rounded-2xl text-lg',
          isConfirming && 'border-amber-500 bg-amber-100 text-amber-900 hover:bg-amber-100',
        )}
        onClick={reopen}
      >
        <Undo2 className="size-5" aria-hidden="true" />
        {isConfirming ? t.reopenConfirm : t.reopen}
      </Button>
    </div>
  )
}
