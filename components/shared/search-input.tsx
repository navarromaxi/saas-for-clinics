"use client"

import { Search } from "lucide-react"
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
        className="pl-9"
      />
    </div>
  )
}
