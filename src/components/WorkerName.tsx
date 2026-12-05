import { UserRound } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_WORKER_NAME_LENGTH, normalizeWorkerName } from '@/lib/worker'

interface WorkerNameProps {
  initial: string
  onSave: (name: string) => void
  /** Shown only when changing an existing name. */
  onCancel?: () => void
}

/** Asks for the worker's family name. Shown once per phone, and again only when the worker taps "変更". */
export function WorkerName({ initial, onSave, onCancel }: WorkerNameProps) {
  const [value, setValue] = useState(initial)
  const [showError, setShowError] = useState(false)

  const submit = () => {
    const name = normalizeWorkerName(value)
    if (!name) {
      setShowError(true)
      return
    }
    onSave(name)
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5 py-10">
      <header className="flex flex-col gap-2">
        <UserRound className="size-8" aria-hidden="true" />
        <h1 className="text-2xl font-semibold tracking-tight">作業者の名前</h1>
        <p className="text-muted-foreground">
          姓を入力してください。完了にした記録に名前が残ります。次回からは入力しなくて大丈夫です。
        </p>
      </header>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <label htmlFor="worker" className="text-sm font-medium">
          姓
        </label>
        <Input
          id="worker"
          autoComplete="family-name"
          placeholder="秋田"
          maxLength={MAX_WORKER_NAME_LENGTH}
          className="h-14 text-xl"
          value={value}
          aria-invalid={showError}
          aria-describedby={showError ? 'worker-error' : undefined}
          onChange={(event) => {
            setValue(event.target.value)
            setShowError(false)
          }}
        />
        {showError && (
          <p id="worker-error" role="alert" className="text-sm text-destructive">
            名前を入力してください
          </p>
        )}
        <Button type="submit" className="h-24 rounded-2xl text-3xl font-semibold">
          はじめる
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" className="h-12 text-base" onClick={onCancel}>
            やめる
          </Button>
        )}
      </form>
    </main>
  )
}
