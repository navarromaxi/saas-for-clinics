import { Stethoscope } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"

type SpecialtyLockedStateProps = {
  title: string
  description: string
}

export function SpecialtyLockedState({ title, description }: SpecialtyLockedStateProps) {
  return <EmptyState icon={Stethoscope} title={title} description={description} />
}
