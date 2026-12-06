import { UserRound } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { type Lang, MESSAGES } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { MAX_WORKER_NAME_LENGTH, normalizeWorkerName } from '@/lib/worker'

const LANG_OPTIONS: { lang: Lang; label: string }[] = [
  { lang: 'ja', label: '日本語' },
  { lang: 'en', label: 'English' },
]

interface WorkerNameProps {
  initial: string
  /** null on a phone that has never chosen: the worker must pick one before starting. */
  initialLang: Lang | null
  onSave: (name: string, lang: Lang) => void
  /** Shown only when changing an existing name. */
  onCancel?: () => void
}

/**
 * Asks for the screen language and the worker's name. Shown once per phone, and again only when the worker
 * taps "変更" / "Change".
 */
export function WorkerName({ initial, initialLang, onSave, onCancel }: WorkerNameProps) {
  const [value, setValue] = useState(initial)
  const [lang, setLang] = useState(initialLang)
  const [showError, setShowError] = useState(false)
  // Until a language is chosen the screen reads in Japanese; the language buttons need no translation.
  const t = MESSAGES[lang ?? 'ja']
  const name = normalizeWorkerName(value)

  const submit = () => {
    if (!name || !lang) {
      setShowError(true)
      return
    }
    onSave(name, lang)
  }

  return (
    <main lang={lang ?? 'ja'} className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5 py-10">
      <div role="radiogroup" aria-label="言語 / Language" className="grid grid-cols-2 gap-2">
        {LANG_OPTIONS.map((option) => (
          <button
            key={option.lang}
            type="button"
            role="radio"
            lang={option.lang}
            aria-checked={lang === option.lang}
            onClick={() => {
              setLang(option.lang)
              setShowError(false)
            }}
            className={cn(
              'h-14 rounded-xl border text-lg transition-colors active:translate-y-px',
              lang === option.lang
                ? 'border-primary bg-primary/5 font-semibold ring-1 ring-primary'
                : 'border-foreground/[0.08] bg-card',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <header className="flex flex-col gap-2">
        <UserRound className="size-8" aria-hidden="true" />
        <h1 className="text-2xl font-semibold tracking-tight">{t.nameTitle}</h1>
        <p className="text-muted-foreground">{t.nameLead}</p>
      </header>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <label htmlFor="worker" className="text-sm font-medium">
          {t.nameLabel}
        </label>
        <Input
          id="worker"
          autoComplete="family-name"
          placeholder={t.namePlaceholder}
          maxLength={MAX_WORKER_NAME_LENGTH}
          className="h-14 text-xl"
          value={value}
          aria-invalid={showError && !name}
          aria-describedby={showError ? 'worker-error' : undefined}
          onChange={(event) => {
            setValue(event.target.value)
            setShowError(false)
          }}
        />
        {showError && (
          <p id="worker-error" role="alert" className="text-sm text-destructive">
            {!lang ? '言語を選んでください / Please choose a language' : t.nameError}
          </p>
        )}
        <Button type="submit" className="h-24 rounded-2xl text-3xl font-semibold">
          {t.start}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" className="h-12 text-base" onClick={onCancel}>
            {t.cancel}
          </Button>
        )}
      </form>
    </main>
  )
}
