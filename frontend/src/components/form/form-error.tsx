import { CircleAlert } from 'lucide-react'

interface FormErrorProps {
  message: string | undefined
}

/** Error for the whole form (e.g. wrong credentials), announced to screen readers when it appears. */
export function FormError({ message }: FormErrorProps) {
  if (!message) return null
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  )
}
