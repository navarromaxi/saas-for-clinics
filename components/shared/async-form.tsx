"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"
import { mutationErrorMessage } from "@/lib/mutation-feedback"

export function AsyncForm({ onSubmit, children, ...props }: React.ComponentProps<"form">) {
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  return <form {...props} aria-busy={pending || undefined} onSubmit={async (event) => {
    event.preventDefault()
    if (busy.current) return
    busy.current = true
    setPending(true)
    try { await onSubmit?.(event) }
    catch (error) { toast.error(mutationErrorMessage(error)) }
    finally { busy.current = false; setPending(false) }
  }}><fieldset disabled={pending} className="contents">{children}</fieldset></form>
}
