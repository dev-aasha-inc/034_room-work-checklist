import { CircleCheckBig, MoonStar, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { doneOn, type DayEnd, formatDay, type Records, tally } from '@/lib/records'
import { ROOMS } from '@/lib/rooms'
import { cn } from '@/lib/utils'

const REOPEN_CONFIRM_MS = 5000
// Ignore taps for a moment after the screen changes, so a double tap cannot end and reopen at once.
const TAP_LOCK_MS = 900

interface DaySummaryProps {
  records: Records
  today: string
}

/** The few numbers worth a glance at the end of the day. */
function DaySummary({ records, today }: DaySummaryProps) {
  const overall = tally(ROOMS, records)
  const percent = overall.total === 0 ? 100 : Math.round((overall.done / overall.total) * 100)
  return (
    <dl className="grid grid-cols-2 gap-2 tabular-nums">
      <div className="rounded-xl bg-muted px-4 py-3">
        <dt className="text-sm text-muted-foreground">今日の完了</dt>
        <dd className="text-3xl font-semibold">
          {doneOn(records, today)}
          <span className="ml-0.5 text-base font-normal">件</span>
        </dd>
      </div>
      <div className="rounded-xl bg-muted px-4 py-3">
        <dt className="text-sm text-muted-foreground">全体（{percent}%）</dt>
        <dd className="text-3xl font-semibold">
          {overall.done}
          <span className="text-base font-normal text-muted-foreground"> / {overall.total}</span>
        </dd>
      </div>
      {overall.blockedRooms > 0 && (
        <p className="col-span-2 text-sm text-muted-foreground">ほかにブロック中 {overall.blockedRooms}室</p>
      )}
    </dl>
  )
}

interface DayEndSheetProps {
  records: Records
  today: string
  onEnd: () => void
  onClose: () => void
}

/** Asks before ending the day. One worker taps it for everyone, once everyone has finished. */
export function DayEndSheet({ records, today, onEnd, onClose }: DayEndSheetProps) {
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
          {formatDay(today)}の作業を終える
        </h2>
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-base leading-relaxed text-amber-900">
          全員の作業が終わってから、<span className="font-semibold">1人だけ</span>が押してください。
          押すと、全員の画面が今日の終了画面に変わります。
        </p>
        <DaySummary records={records} today={today} />
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button variant="outline" className="h-14 text-lg" onClick={onClose}>
            やめる
          </Button>
          <Button className="h-14 text-lg" onClick={onEnd}>
            作業を終える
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
          <h1 className="text-2xl font-semibold">{formatDay(today)}の作業は終了しました</h1>
          <p className="text-muted-foreground tabular-nums">
            {end.at.slice(11, 16)} ・ {end.by} さんが終了
          </p>
        </div>
        <DaySummary records={records} today={today} />
        <p className="text-center text-lg">おつかれさまでした</p>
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
        {isConfirming ? 'もう一度押すと作業に戻る' : '取り消して作業に戻る'}
      </Button>
    </div>
  )
}
