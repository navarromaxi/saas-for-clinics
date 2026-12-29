"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"
import { Button as BaseButton } from "@/components/ui/button"
import { mutationErrorMessage } from "@/lib/mutation-feedback"

// Use at mutation entry points. A ref also guards rapid clicks before React renders.
export function Button({ onClick, disabled, children, ...props }: React.ComponentProps<typeof BaseButton>) {
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  return <BaseButton {...props} disabled={disabled || pending} aria-busy={pending || undefined} onClick={onClick ? async (event) => {
    if (busy.current) { event.preventDefault(); return }
    busy.current = true
    try {
      const result = onClick(event) as unknown
      if (result && typeof (result as Promise<unknown>).then === "function") {
        setPending(true)
        await result
      }
    } catch (error) { toast.error(mutationErrorMessage(error)) }
    finally { busy.current = false; setPending(false) }
  } : undefined}>{children}</BaseButton>
}
