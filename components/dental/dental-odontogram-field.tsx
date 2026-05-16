"use client"

import { ChevronDown, Info, MonitorSmartphone, Smile } from "lucide-react"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  DENTAL_ODONTOGRAM_CHILD_ROWS,
  DENTAL_ODONTOGRAM_ROWS,
  DENTAL_TOOTH_STATUS_OPTIONS,
  DENTAL_TOOTH_SURFACE_OPTIONS,
  getDentalToothStatusMeta,
} from "@/lib/dental-odontogram"
import type { DentalToothRecord, DentalToothStatus, DentalToothSurface } from "@/lib/types"

interface DentalOdontogramFieldProps {
  records: DentalToothRecord[]
  onChange: (records: DentalToothRecord[]) => void
  title?: string
  description?: string
  onSelectedToothChange?: (tooth: string) => void
  mode?: "adult" | "child"
  noteValue?: string
  onNoteChange?: (value: string) => void
  noteLabel?: string
  notePlaceholder?: string
  noteDisabled?: boolean
  noteHistoryContent?: ReactNode
}

type ToothKind = "incisor" | "canine" | "premolar" | "molar"

const DEFAULT_SELECTED_TOOTH = "11"
const DEFAULT_SELECTED_CHILD_TOOTH = "51"
const EMPTY_TOOTH_FILL = "#ffffff"
const EMPTY_TOOTH_STROKE = "#cbd5e1"

function normalizeEditableRecords(records: DentalToothRecord[] | undefined) {
  if (!Array.isArray(records)) return []

  return records
    .filter((record) => record && typeof record.tooth === "string" && typeof record.status === "string")
    .map((record) => ({
      tooth: record.tooth,
      status: record.status,
      customStatusLabel: record.customStatusLabel,
      surfaces: Array.isArray(record.surfaces) ? [...record.surfaces] : undefined,
      notes: record.notes,
    }))
    .sort((a, b) => a.tooth.localeCompare(b.tooth))
}

function getToothKind(tooth: string): ToothKind {
  const position = tooth.at(-1)
  if (position === "1" || position === "2") return "incisor"
  if (position === "3") return "canine"
  if (position === "4" || position === "5") return "premolar"
  return "molar"
}

function getToothSilhouette(kind: ToothKind) {
  switch (kind) {
    case "incisor":
      return "M32 8C24 8 18 13 16 22C14 33 17 44 21 55C23 61 24 68 27 74C29 77 35 77 37 74C40 68 41 61 43 55C47 44 50 33 48 22C46 13 40 8 32 8Z"
    case "canine":
      return "M32 6C25 6 19 12 17 22C14 35 18 47 22 57C24 63 25 70 29 78C30 80 34 80 35 78C39 70 40 63 42 57C46 47 50 35 47 22C45 12 39 6 32 6Z"
    case "premolar":
      return "M32 8C21 8 14 15 13 25C12 35 16 44 19 53C21 59 21 66 19 75C24 73 27 69 30 63C31 61 33 61 34 63C37 69 40 73 45 75C43 66 43 59 45 53C48 44 52 35 51 25C50 15 43 8 32 8Z"
    case "molar":
      return "M32 8C19 8 11 16 10 27C9 38 14 47 18 55C20 60 20 67 17 76C23 74 27 70 30 64C31 62 33 62 34 64C37 70 41 74 47 76C44 67 44 60 46 55C50 47 55 38 54 27C53 16 45 8 32 8Z"
  }
}

function getSurfaceLabel(surface: DentalToothSurface) {
  return DENTAL_TOOTH_SURFACE_OPTIONS.find((option) => option.value === surface)?.label ?? surface
}

function getSurfaceShortLabel(surface: DentalToothSurface) {
  return DENTAL_TOOTH_SURFACE_OPTIONS.find((option) => option.value === surface)?.shortLabel ?? surface
}

function SurfaceBadgeList({ surfaces }: { surfaces?: DentalToothSurface[] }) {
  if (!surfaces || surfaces.length === 0) return null

  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {surfaces.map((surface) => (
        <Badge key={surface} variant="outline" className="px-2 py-0 text-[10px]">
          {getSurfaceShortLabel(surface)}
        </Badge>
      ))}
    </div>
  )
}

function OdontogramLegend({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`rounded-2xl border border-border/80 bg-white/95 p-3 shadow-[0_18px_40px_rgba(15,23,42,0.12)] backdrop-blur ${
        compact ? "max-h-[65vh] overflow-y-auto" : ""
      }`}
    >
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Info className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Leyenda</p>
          <p className="text-[11px] text-muted-foreground">Estados y superficies del odontograma</p>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        {DENTAL_TOOTH_STATUS_OPTIONS.map((option) => (
          <div key={option.value} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-2.5 py-2">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-3 w-3 rounded-full border"
                style={{
                  backgroundColor: option.fillColor,
                  borderColor: option.strokeColor,
                }}
              />
              <span className="text-xs font-medium text-foreground">{option.label}</span>
            </div>
            <Badge variant="outline" className={`${option.badgeClassName} px-2 py-0 text-[10px]`}>
              {option.value}
            </Badge>
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-xl border border-dashed border-border/80 bg-muted/25 p-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Superficies</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {DENTAL_TOOTH_SURFACE_OPTIONS.map((surface) => (
            <Badge key={surface.value} variant="outline" className="bg-background px-2 py-0 text-[10px]">
              {surface.shortLabel} · {surface.label}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  )
}

function ToothIcon({
  tooth,
  status,
  surfaces,
  selected,
  orientation,
  interactive = false,
  onSurfaceToggle,
  size = "default",
}: {
  tooth: string
  status?: DentalToothStatus
  surfaces?: DentalToothSurface[]
  selected: boolean
  orientation: "upper" | "lower"
  interactive?: boolean
  onSurfaceToggle?: (surface: DentalToothSurface) => void
  size?: "default" | "tablet"
}) {
  const meta = getDentalToothStatusMeta(status)
  const stroke = meta?.strokeColor ?? EMPTY_TOOTH_STROKE
  const accent = meta?.textColor ?? "#64748b"
  const silhouette = getToothSilhouette(getToothKind(tooth))
  const groupTransform = orientation === "lower" ? "translate(0 88) scale(1 -1)" : undefined
  const rootIndicatorColor = status === "ausente" ? "#ef4444" : accent
  const clipId = `tooth-clip-${tooth}-${orientation}`
  const hasSurfaceSelection = Array.isArray(surfaces) && surfaces.length > 0
  const baseFill = status && !hasSurfaceSelection ? meta?.fillColor ?? EMPTY_TOOTH_FILL : EMPTY_TOOTH_FILL
  const leftFill = surfaces?.includes("mesial") ? meta?.fillColor ?? EMPTY_TOOTH_FILL : EMPTY_TOOTH_FILL
  const rightFill = surfaces?.includes("distal") ? meta?.fillColor ?? EMPTY_TOOTH_FILL : EMPTY_TOOTH_FILL
  const topFill = surfaces?.includes("oclusal") ? meta?.fillColor ?? EMPTY_TOOTH_FILL : EMPTY_TOOTH_FILL
  const centerFill = surfaces?.includes("vestibular") ? meta?.fillColor ?? EMPTY_TOOTH_FILL : EMPTY_TOOTH_FILL
  const bottomFill = surfaces?.includes("lingual") ? meta?.fillColor ?? EMPTY_TOOTH_FILL : EMPTY_TOOTH_FILL
  const interactiveSurfaceClass = interactive ? "cursor-pointer transition-opacity hover:opacity-85" : ""

  const handleSurfaceClick = (surface: DentalToothSurface) => {
    if (!interactive || !onSurfaceToggle) return
    onSurfaceToggle(surface)
  }

  return (
    <svg
      viewBox="0 0 64 88"
      className={`drop-shadow-[0_10px_18px_rgba(15,23,42,0.08)] ${
        size === "tablet" ? "h-[5.6rem] w-[4.2rem]" : "h-[4.9rem] w-[3.7rem]"
      }`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={silhouette} />
        </clipPath>
      </defs>
      {selected ? <ellipse cx="32" cy="44" rx="27" ry="36" fill="rgba(13,148,136,0.12)" /> : null}
      <g transform={groupTransform}>
        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="0" width="64" height="88" fill={baseFill} />
          <polygon
            points="8,10 31,10 24,78 10,78"
            fill={leftFill}
            className={interactiveSurfaceClass}
            onClick={() => handleSurfaceClick("mesial")}
          />
          <polygon
            points="33,10 56,10 54,78 40,78"
            fill={rightFill}
            className={interactiveSurfaceClass}
            onClick={() => handleSurfaceClick("distal")}
          />
          <polygon
            points="17,10 47,10 42,28 22,28"
            fill={topFill}
            className={interactiveSurfaceClass}
            onClick={() => handleSurfaceClick("oclusal")}
          />
          <polygon
            points="22,30 42,30 39,49 25,49"
            fill={centerFill}
            className={interactiveSurfaceClass}
            onClick={() => handleSurfaceClick("vestibular")}
          />
          <polygon
            points="22,51 42,51 39,75 25,75"
            fill={bottomFill}
            className={interactiveSurfaceClass}
            onClick={() => handleSurfaceClick("lingual")}
          />
        </g>
        <path d={silhouette} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
        <path
          d="M22 20C24 16 28 14 32 14C36 14 40 16 42 20"
          fill="none"
          stroke="rgba(255,255,255,0.95)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M22 30C25 33 28 35 32 35C36 35 39 33 42 30"
          fill="none"
          stroke="rgba(255,255,255,0.9)"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </g>
      {status === "ausente" ? (
        <>
          <path d="M16 20L48 68" stroke={rootIndicatorColor} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M48 20L16 68" stroke={rootIndicatorColor} strokeWidth="3.2" strokeLinecap="round" />
        </>
      ) : null}
      {status ? <circle cx="52" cy="16" r="5" fill={accent} stroke="white" strokeWidth="2" /> : null}
    </svg>
  )
}

function ToothButton({
  tooth,
  status,
  surfaces,
  selected,
  orientation,
  onClick,
  tabletMode = false,
}: {
  tooth: string
  status?: DentalToothStatus
  surfaces?: DentalToothSurface[]
  selected: boolean
  orientation: "upper" | "lower"
  onClick: () => void
  tabletMode?: boolean
}) {
  const meta = getDentalToothStatusMeta(status)

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col items-center rounded-2xl border transition ${
        tabletMode ? "min-w-[5rem] px-2 py-3" : "min-w-[4.4rem] px-1.5 py-2"
      } ${
        selected
          ? "border-primary bg-primary/5 shadow-sm ring-2 ring-primary/20"
          : "border-transparent hover:border-primary/30 hover:bg-muted/35"
      }`}
    >
      {orientation === "upper" ? (
        <span
          className={`mb-1 inline-flex items-center justify-center rounded-full border font-semibold ${
            tabletMode ? "min-w-9 px-2.5 py-1 text-xs" : "min-w-8 px-2 py-0.5 text-[11px]"
          }`}
          style={{
            borderColor: meta?.strokeColor ?? "#cbd5e1",
            color: meta?.textColor ?? "#475569",
            backgroundColor: meta?.fillColor ?? "#ffffff",
          }}
        >
          {tooth}
        </span>
      ) : null}

      <ToothIcon
        tooth={tooth}
        status={status}
        surfaces={surfaces}
        selected={selected}
        orientation={orientation}
        size={tabletMode ? "tablet" : "default"}
      />

      {orientation === "lower" ? (
        <span
          className={`mt-1 inline-flex items-center justify-center rounded-full border font-semibold ${
            tabletMode ? "min-w-9 px-2.5 py-1 text-xs" : "min-w-8 px-2 py-0.5 text-[11px]"
          }`}
          style={{
            borderColor: meta?.strokeColor ?? "#cbd5e1",
            color: meta?.textColor ?? "#475569",
            backgroundColor: meta?.fillColor ?? "#ffffff",
          }}
        >
          {tooth}
        </span>
      ) : null}

      <span className={`mt-1 text-center font-medium leading-tight text-muted-foreground ${tabletMode ? "text-[11px]" : "text-[10px]"}`}>
        {meta?.label ?? "Sin estado"}
      </span>
      <SurfaceBadgeList surfaces={surfaces} />
    </button>
  )
}

export function DentalOdontogramField({
  records,
  onChange,
  title = "Odontograma",
  description = "Actualiza el estado actual de las piezas tratadas en esta consulta.",
  onSelectedToothChange,
  mode = "adult",
  noteValue,
  onNoteChange,
  noteLabel = "Notas clinicas de la pieza",
  notePlaceholder = "Ej: caries controlada, restauracion nueva, revisar en proximo control.",
  noteDisabled,
  noteHistoryContent,
}: DentalOdontogramFieldProps) {
  const rows = mode === "child" ? DENTAL_ODONTOGRAM_CHILD_ROWS : DENTAL_ODONTOGRAM_ROWS
  const availableTeeth = useMemo(() => rows.flat() as string[], [rows])
  const defaultSelectedTooth = mode === "child" ? DEFAULT_SELECTED_CHILD_TOOTH : DEFAULT_SELECTED_TOOTH
  const [selectedTooth, setSelectedTooth] = useState(defaultSelectedTooth)
  const [tabletMode, setTabletMode] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)
  const normalizedRecords = useMemo(() => normalizeEditableRecords(records), [records])
  const recordsMap = useMemo(() => new Map(normalizedRecords.map((record) => [record.tooth, record])), [normalizedRecords])
  const selectedRecord = recordsMap.get(selectedTooth)
  const selectedStatus = selectedRecord?.status
  const selectedCustomStatusLabel = selectedRecord?.customStatusLabel ?? ""
  const selectedSurfaces = selectedRecord?.surfaces ?? []
  const resolvedNoteValue = noteValue ?? selectedRecord?.notes ?? ""
  const resolvedNoteDisabled = noteDisabled ?? !selectedStatus
  const statusSummary = DENTAL_TOOTH_STATUS_OPTIONS
    .map((option) => ({
      ...option,
      total: normalizedRecords.filter((record) => record.status === option.value).length,
    }))
    .filter((option) => option.total > 0)

  useEffect(() => {
    if (!availableTeeth.includes(selectedTooth)) {
      setSelectedTooth(defaultSelectedTooth)
      onSelectedToothChange?.(defaultSelectedTooth)
    }
  }, [availableTeeth, defaultSelectedTooth, onSelectedToothChange, selectedTooth])

  useEffect(() => {
    if (typeof window === "undefined") return

    const mediaQuery = window.matchMedia("(min-width: 768px) and (max-width: 1279px)")
    const updateMode = () => setTabletMode(mediaQuery.matches)

    updateMode()
    mediaQuery.addEventListener("change", updateMode)
    return () => mediaQuery.removeEventListener("change", updateMode)
  }, [])

  const selectTooth = (tooth: string) => {
    setSelectedTooth(tooth)
    onSelectedToothChange?.(tooth)
  }

  const updateSelectedTooth = (next: {
    status?: DentalToothStatus
    customStatusLabel?: string
    notes?: string
    surfaces?: DentalToothSurface[]
  }) => {
    const current = normalizedRecords.find((record) => record.tooth === selectedTooth)
    const status = next.status ?? current?.status
    const customStatusLabel = next.customStatusLabel ?? current?.customStatusLabel
    const notes = next.notes ?? current?.notes
    const surfaces = next.surfaces ?? current?.surfaces

    if (!status) {
      onChange(normalizedRecords.filter((record) => record.tooth !== selectedTooth))
      return
    }

    const withoutCurrent = normalizedRecords.filter((record) => record.tooth !== selectedTooth)
    onChange(
      [...withoutCurrent, {
        tooth: selectedTooth,
        status,
        customStatusLabel: status === "otro" ? customStatusLabel?.trim() || undefined : undefined,
        surfaces: surfaces && surfaces.length > 0 ? surfaces : undefined,
        notes,
      }].sort((a, b) => a.tooth.localeCompare(b.tooth)),
    )
  }

  const clearSelectedTooth = () => {
    onChange(normalizedRecords.filter((record) => record.tooth !== selectedTooth))
  }

  const toggleSurface = (surface: DentalToothSurface) => {
    if (!selectedStatus) {
      toast.error("Primero selecciona un estado clínico para la pieza")
      return
    }

    const nextSurfaces = selectedSurfaces.includes(surface)
      ? selectedSurfaces.filter((item) => item !== surface)
      : [...selectedSurfaces, surface]

    const orderedSurfaces = DENTAL_TOOTH_SURFACE_OPTIONS
      .map((option) => option.value)
      .filter((value) => nextSurfaces.includes(value))

    updateSelectedTooth({ surfaces: orderedSurfaces })
  }

  return (
    <div className="space-y-4 rounded-xl border p-4">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {statusSummary.length === 0 ? (
          <Badge variant="outline">Sin piezas registradas</Badge>
        ) : (
          statusSummary.map((item) => (
            <Badge key={item.value} variant="outline" className={item.badgeClassName}>
              {item.label}: {item.total}
            </Badge>
          ))
        )}
      </div>

      {tabletMode ? (
        <div className="flex items-center gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-3 py-2 text-sky-900">
          <MonitorSmartphone className="h-4 w-4 shrink-0" />
          <p className="text-xs font-medium">
            Modo tablet activo: piezas y controles ampliados para una carga mas comoda en consultorio.
          </p>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-4">
          <div className="xl:hidden">
            <Collapsible open={legendOpen} onOpenChange={setLegendOpen}>
              <div className="rounded-2xl border border-border/80 bg-white/90 p-2">
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost" className="flex w-full items-center justify-between rounded-xl px-3 py-2">
                    <div className="text-left">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Leyenda</p>
                      <p className="text-[11px] text-muted-foreground">Estados y superficies del odontograma</p>
                    </div>
                    <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${legendOpen ? "rotate-180" : ""}`} />
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="pt-2">
                  <OdontogramLegend compact />
                </CollapsibleContent>
              </div>
            </Collapsible>
          </div>

          <div className="relative rounded-[1.75rem] border bg-[radial-gradient(circle_at_top,_rgba(236,253,245,0.85),_rgba(248,250,252,0.9)_34%,_rgba(255,255,255,1)_100%)] p-4 md:p-5">
            <div className="mb-4 hidden xl:block">
              <Collapsible open={legendOpen} onOpenChange={setLegendOpen}>
                <div className="rounded-2xl border border-border/80 bg-white/90 p-2">
                  <CollapsibleTrigger asChild>
                    <Button type="button" variant="ghost" className="flex w-full items-center justify-between rounded-xl px-3 py-2">
                      <div className="text-left">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Leyenda</p>
                        <p className="text-[11px] text-muted-foreground">Estados y superficies del odontograma</p>
                      </div>
                      <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${legendOpen ? "rotate-180" : ""}`} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-2">
                    <OdontogramLegend />
                  </CollapsibleContent>
                </div>
              </Collapsible>
            </div>
            <div className="rounded-[1.4rem] border border-dashed border-border/70 bg-white/80 px-3 py-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
              <div className="space-y-5">
                {rows.map((row, index) => {
                  const orientation = index < 2 ? "upper" : "lower"
                  const rowLabel =
                    index === 0 ? "Cuadrante 1" : index === 1 ? "Cuadrante 2" : index === 2 ? "Cuadrante 4" : "Cuadrante 3"

                  return (
                    <div key={row.join("-")} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground/80">
                          {rowLabel}
                        </p>
                        <div className="h-px flex-1 bg-gradient-to-r from-border/70 to-transparent" />
                      </div>
                      <div
                        className="grid gap-2 sm:gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}
                      >
                        {row.map((tooth) => {
                          const record = recordsMap.get(tooth)

                          return (
                            <ToothButton
                              key={tooth}
                              tooth={tooth}
                              status={record?.status}
                              surfaces={record?.surfaces}
                              selected={tooth === selectedTooth}
                              orientation={orientation}
                              onClick={() => selectTooth(tooth)}
                              tabletMode={tabletMode}
                            />
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            El odontograma muestra el estado acumulado del paciente. Puedes registrar pieza completa o solo superficies.
          </p>
        </div>

        <div className={`rounded-xl border p-4 ${tabletMode ? "xl:sticky xl:top-4" : ""}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Pieza {selectedTooth}</p>
              <p className="text-xs text-muted-foreground">
                {selectedStatus ? `Estado actual: ${getDentalToothStatusMeta(selectedStatus)?.label}` : "Sin estado cargado"}
              </p>
            </div>
            <Smile className="h-5 w-5 text-muted-foreground" />
          </div>

          <div className={`mt-4 flex items-center justify-center rounded-2xl border bg-muted/20 ${tabletMode ? "p-6" : "p-4"}`}>
            <ToothIcon
              tooth={selectedTooth}
              status={selectedStatus}
              surfaces={selectedSurfaces}
              selected
              orientation={selectedTooth.startsWith("1") || selectedTooth.startsWith("2") ? "upper" : "lower"}
              interactive
              onSurfaceToggle={toggleSurface}
              size={tabletMode ? "tablet" : "default"}
            />
          </div>

          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label>Estado clinico</Label>
              <Select
                value={selectedStatus ?? ""}
                onValueChange={(value) =>
                  updateSelectedTooth({
                    status: value as DentalToothStatus,
                    customStatusLabel: value === "otro" ? selectedCustomStatusLabel : undefined,
                    surfaces: selectedSurfaces,
                  })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar estado" />
                </SelectTrigger>
                <SelectContent>
                  {DENTAL_TOOTH_STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedStatus === "otro" ? (
              <div className="space-y-1.5">
                <Label>Nombre del hallazgo</Label>
                <Input
                  value={selectedCustomStatusLabel}
                  onChange={(event) => updateSelectedTooth({ customStatusLabel: event.target.value })}
                  placeholder="Ej: fractura, movilidad, fisura, desgaste"
                />
              </div>
            ) : null}

            <div className="space-y-2">
              <Label>Superficies</Label>
              <div className={`grid gap-2 ${tabletMode ? "grid-cols-3" : "grid-cols-2"}`}>
                {DENTAL_TOOTH_SURFACE_OPTIONS.map((surface) => {
                  const active = selectedSurfaces.includes(surface.value)

                  return (
                    <button
                      key={surface.value}
                      type="button"
                      onClick={() => toggleSurface(surface.value)}
                      disabled={!selectedStatus}
                      className={`rounded-xl border text-left transition ${
                        tabletMode ? "px-3 py-3 text-sm" : "px-3 py-2 text-xs"
                      } ${
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:border-primary/30"
                      } disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                      <span className="block font-semibold">{surface.label}</span>
                      <span className={`block uppercase tracking-wide ${tabletMode ? "text-[11px]" : "text-[10px]"}`}>{surface.shortLabel}</span>
                    </button>
                  )
                })}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Primero elige el estado clínico. Después puedes marcar superficies desde aquí o tocando directamente el diente grande.
              </p>
            </div>

            {noteHistoryContent ? <div className="space-y-2">{noteHistoryContent}</div> : null}

            <div className="space-y-1.5">
              <Label>{noteLabel}</Label>
              <Textarea
                value={resolvedNoteValue}
                onChange={(event) => {
                  if (onNoteChange) {
                    onNoteChange(event.target.value)
                    return
                  }

                  updateSelectedTooth({ notes: event.target.value })
                }}
                placeholder={notePlaceholder}
                rows={4}
                disabled={resolvedNoteDisabled}
              />
            </div>

            {selectedSurfaces.length > 0 ? (
              <div className="rounded-xl border border-dashed p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Superficies activas</p>
                <p className="mt-1 text-xs text-foreground">
                  {selectedSurfaces.map((surface) => getSurfaceLabel(surface)).join(", ")}
                </p>
              </div>
            ) : null}

            <button
              type="button"
              onClick={clearSelectedTooth}
              disabled={!selectedRecord}
              className="text-xs font-medium text-muted-foreground underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:no-underline"
            >
              Limpiar pieza seleccionada
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
