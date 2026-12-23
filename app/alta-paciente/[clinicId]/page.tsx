import { QrRequestForm } from "@/components/administration/qr-request-form"
export default async function Page({ params }: { params: Promise<{ clinicId: string }> }) {
  return <QrRequestForm clinicId={(await params).clinicId} kind="enrollment" />
}
