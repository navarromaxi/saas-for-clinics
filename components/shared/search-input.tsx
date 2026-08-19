"use client"

import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { useEffect, useState } from "react"

interface SearchInputProps {
  placeholder?: string
  value?: string
  onSearch: (value: string) => void
  className?: string
}

export function SearchInput({ placeholder = "Buscar...", value: controlledValue, onSearch, className }: SearchInputProps) {
  const isControlled = controlledValue !== undefined
  const [internalValue, setInternalValue] = useState("")
  const value = isControlled ? controlledValue : internalValue

  useEffect(() => {
    const timer = setTimeout(() => onSearch(value), 300)
    return () => clearTimeout(timer)
  }, [value, onSearch])

  return (
    <div className={`relative ${className ?? ""}`}>
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          if (!isControlled) setInternalValue(e.target.value)
        }}
        className="h-10 rounded-xl border-border/80 bg-background/80 pl-9 pr-9 shadow-sm focus-visible:ring-primary/25"
      />
      {value ? <button type="button" onClick={() => { if (!isControlled) setInternalValue(""); onSearch("") }} className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Limpiar búsqueda"><X className="h-3.5 w-3.5" /></button> : null}
    </div>
  )
}
