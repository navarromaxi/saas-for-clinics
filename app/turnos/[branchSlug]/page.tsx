import { BranchBookingForm } from "@/components/public/branch-booking-form"
import { getOnlineBookingSlug } from "@/lib/online-booking-slug"
import { getPublicBookableBranchByPath } from "@/lib/online-booking-server"

const DEFAULT_TERMS =
  "Comprendo que la reserva requiere una seña previa para confirmar el turno."

export default async function PublicBranchBookingPage({
  params,
}: {
  params: Promise<{ branchSlug: string }>
}) {
  const { branchSlug } = await params

  try {
    const branch = await getPublicBookableBranchByPath(branchSlug)

    return (
      <BranchBookingForm
        branchId={branch.id}
        branchName={branch.name}
        clinicName={branch.clinicName}
        publicPath={`/turnos/${getOnlineBookingSlug(branch)}`}
        depositAmount={branch.onlineBookingDepositAmount ?? 500}
        terms={branch.onlineBookingTerms ?? DEFAULT_TERMS}
      />
    )
  } catch (error) {
    return (
      <div className="mx-auto flex min-h-screen max-w-2xl items-center justify-center px-4 py-10">
        <div className="rounded-xl border bg-background p-8 text-center">
          <h1 className="text-2xl font-bold">Reservas no disponibles</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {error instanceof Error ? error.message : "No se pudo cargar la reserva online de esta sucursal."}
          </p>
        </div>
      </div>
    )
  }
}
