import { Lock } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BLOCK_REASONS, useMessages } from '@/lib/i18n'
import { cn } from '@/lib/utils'

// The choice for a reason typed by hand; never stored itself.
const OTHER = 'other'
const MAX_REASON_LENGTH = 40

interface BlockSheetProps {
  roomLabel: number
  onBlock: (reason: string) => void
  onClose: () => void
}

/** Asks why a room is blocked. A sheet over the bottom of the screen, within reach of the thumb. */
export function BlockSheet({ roomLabel, onBlock, onClose }: BlockSheetProps) {
  const t = useMessages()
  const [choice, setChoice] = useState<string>(BLOCK_REASONS[0])
  const [other, setOther] = useState('')
  const [showError, setShowError] = useState(false)

  const submit = () => {
    const reason = choice === OTHER ? other.trim().slice(0, MAX_REASON_LENGTH) : choice
    if (!reason) {
      setShowError(true)
      return
    }
    onBlock(reason)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="block-title"
        className="flex w-full max-w-md flex-col gap-3 rounded-t-3xl bg-background px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="block-title" className="flex items-center gap-2 text-xl font-semibold tabular-nums">
          <Lock className="size-5" aria-hidden="true" />
          {t.blockTitle(roomLabel)}
        </h2>
        <div role="radiogroup" aria-labelledby="block-title" className="flex flex-col gap-2">
          {[...BLOCK_REASONS, OTHER].map((reason) => (
            <button
              key={reason}
              type="button"
              role="radio"
              aria-checked={choice === reason}
              onClick={() => {
                setChoice(reason)
                setShowError(false)
              }}
              className={cn(
                'h-14 rounded-xl border px-4 text-left text-lg transition-colors active:translate-y-px',
                choice === reason ? 'border-primary bg-primary/5 font-semibold ring-1 ring-primary' : 'border-foreground/[0.08]',
              )}
            >
              {reason === OTHER ? t.blockOther : t.blockReason(reason)}
            </button>
          ))}
        </div>
        {choice === OTHER && (
          <Input
            aria-label={t.blockOtherLabel}
            placeholder={t.blockOtherPlaceholder}
            maxLength={MAX_REASON_LENGTH}
            className="h-12 text-lg"
            value={other}
            aria-invalid={showError}
            onChange={(event) => {
              setOther(event.target.value)
              setShowError(false)
            }}
          />
        )}
        {showError && (
          <p role="alert" className="text-sm text-destructive">
            {t.blockError}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button variant="outline" className="h-14 text-lg" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button className="h-14 text-lg" onClick={submit}>
            {t.blockSubmit}
          </Button>
        </div>
      </div>
    </div>
  )
}
