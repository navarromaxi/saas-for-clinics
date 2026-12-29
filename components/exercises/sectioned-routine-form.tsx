"use client"

import { useState } from "react"
import { Copy, Plus, Trash2 } from "lucide-react"
import type { Exercise, Routine } from "@/lib/types"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/shared/async-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"

type RoutineCreateData = Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">
type Section = { id: string; title: string; items: Routine["exerciseItems"] }
const newId = () => crypto.randomUUID()

function fromRoutine(routine?: Routine | null): Section[] {
  if (!routine) return [{ id: newId(), title: "Sección 1", items: [] }]
  const map = new Map<string, Section>()
  routine.exerciseItems.forEach((item) => { const id = item.sectionId ?? "legacy"; if (!map.has(id)) map.set(id, { id, title: item.sectionTitle ?? "Ejercicios", items: [] }); map.get(id)!.items.push(item) })
  return [...map.values()]
}

function SectionedRoutineFormContent({ open, onOpenChange, exercises, initialRoutine, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; exercises: Exercise[]; initialRoutine?: Routine | null; onSubmit: (data: RoutineCreateData) => void | Promise<void> }) {
  const [name, setName] = useState(initialRoutine?.name ?? "")
  const [description, setDescription] = useState(initialRoutine?.description ?? "")
  const [goal, setGoal] = useState(initialRoutine?.goal ?? "")
  const [difficulty, setDifficulty] = useState<Routine["difficulty"]>(initialRoutine?.difficulty ?? "basico")
  const [sections, setSections] = useState<Section[]>(() => fromRoutine(initialRoutine))
  
  const updateSection = (id: string, change: Partial<Section>) => setSections((current) => current.map((section) => section.id === id ? { ...section, ...change } : section))
  const addExercise = (sectionId: string) => updateSection(sectionId, { items: [...(sections.find((section) => section.id === sectionId)?.items ?? []), { exerciseId: exercises[0]?.id ?? "", order: 0, prescription: "", videoUrl: "" }] })
  const save = async () => { const items = sections.flatMap((section) => section.items.filter((item) => item.exerciseId).map((item) => ({ ...item, sectionId: section.id, sectionTitle: section.title.trim() || "Sin título" }))).map((item, order) => ({ ...item, order: order + 1 })); if (!name.trim()) return toast.error("Ingresá un nombre para la rutina."); if (!items.length) return toast.error("Agregá al menos un ejercicio."); await onSubmit({ name: name.trim(), description: description.trim(), goal: goal.trim(), difficulty, exerciseItems: items }); onOpenChange(false) }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[92vh] max-w-6xl overflow-y-auto"><DialogHeader><DialogTitle>{initialRoutine ? "Editar rutina" : "Nueva rutina"}</DialogTitle></DialogHeader><div className="grid gap-5 lg:grid-cols-[.75fr_1.25fr]"><section className="space-y-4"><div><Label>Nombre de rutina</Label><Input className="mt-1" value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej.: Lumbalgia · semana 1" /></div><div><Label>Dificultad</Label><Select value={difficulty} onValueChange={(value) => setDifficulty(value as Routine["difficulty"])}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="basico">Básico</SelectItem><SelectItem value="intermedio">Intermedio</SelectItem><SelectItem value="avanzado">Avanzado</SelectItem></SelectContent></Select></div><div><Label>Objetivo terapéutico</Label><Input className="mt-1" value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="Ej.: Mejorar movilidad lumbar" /></div><div><Label>Descripción</Label><Textarea className="mt-1" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Indicaciones generales" /></div><p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-950">Armá bloques como movilidad, fortalecimiento o vuelta a la calma. Podés duplicar una sección para reutilizarla.</p></section><section className="space-y-4 rounded-2xl border p-3">{sections.map((section, sectionIndex) => <div key={section.id} className="overflow-hidden rounded-xl border"><div className="flex items-center gap-2 border-b bg-slate-50 p-3"><span className="text-xs font-bold text-slate-500">SECCIÓN {sectionIndex + 1}</span><Input value={section.title} onChange={(event) => updateSection(section.id, { title: event.target.value })} className="h-8 border-0 bg-transparent font-bold shadow-none focus-visible:ring-0" placeholder="Ej.: Movilidad" /><Button type="button" variant="ghost" size="icon" title="Duplicar sección" onClick={() => setSections((current) => { const copy = { id: newId(), title: `${section.title} (copia)`, items: section.items.map((item) => ({ ...item })) }; const index = current.findIndex((item) => item.id === section.id); return [...current.slice(0, index + 1), copy, ...current.slice(index + 1)] })}><Copy className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="icon" className="text-destructive" disabled={sections.length === 1} onClick={() => setSections((current) => current.filter((item) => item.id !== section.id))}><Trash2 className="h-4 w-4" /></Button></div><div className="space-y-2 p-3">{section.items.map((item, itemIndex) => <div key={`${section.id}-${itemIndex}`} className="grid gap-2 rounded-lg border p-2 md:grid-cols-[1.2fr_.8fr_1fr_auto]"><select value={item.exerciseId} onChange={(event) => updateSection(section.id, { items: section.items.map((row, index) => index === itemIndex ? { ...row, exerciseId: event.target.value } : row) })} className="h-9 rounded-md border bg-background px-2 text-sm"><option value="">Elegir ejercicio</option>{exercises.map((exercise) => <option value={exercise.id} key={exercise.id}>{exercise.name}</option>)}</select><Input value={item.prescription ?? ""} onChange={(event) => updateSection(section.id, { items: section.items.map((row, index) => index === itemIndex ? { ...row, prescription: event.target.value } : row) })} placeholder="Dosis / repeticiones" /><Input value={item.videoUrl ?? ""} onChange={(event) => updateSection(section.id, { items: section.items.map((row, index) => index === itemIndex ? { ...row, videoUrl: event.target.value } : row) })} placeholder="Video (opcional)" /><Button type="button" variant="ghost" size="icon" className="text-destructive" onClick={() => updateSection(section.id, { items: section.items.filter((_, index) => index !== itemIndex) })}><Trash2 className="h-4 w-4" /></Button></div>)}<Button type="button" variant="outline" size="sm" onClick={async () => await addExercise(section.id)} disabled={!exercises.length}><Plus className="mr-1 h-4 w-4" />Agregar ejercicio</Button></div></div>)}<Button type="button" variant="secondary" size="sm" onClick={() => setSections((current) => [...current, { id: newId(), title: `Sección ${current.length + 1}`, items: [] }])}><Plus className="mr-1 h-4 w-4" />Agregar sección</Button></section></div><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button><Button type="button" onClick={save}>Guardar rutina</Button></div></DialogContent></Dialog>
}

export function SectionedRoutineForm(props: Parameters<typeof SectionedRoutineFormContent>[0]) {
  if (!props.open) return null
  return <SectionedRoutineFormContent key={props.initialRoutine?.id ?? "new"} {...props} />
}
