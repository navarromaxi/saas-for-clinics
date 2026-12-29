"use client"

import Image from "next/image"

import { AsyncForm } from "@/components/shared/async-form"
import { useEffect, useState, type ChangeEvent } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/shared/async-button"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { uploadFilesToStorage } from "@/lib/supabase/storage"
import { filesToAttachments } from "@/lib/attachments"
import { Badge } from "@/components/ui/badge"
import { getClinicSpecialtyConfig } from "@/lib/clinic-specialties"

const clinicSchema = z.object({
  name: z.string().min(1, "Ingrese el nombre de la clinica"),
  address: z.string().min(1, "Ingrese la direccion"),
  phone: z.string().min(1, "Ingrese el telefono"),
  email: z.string().email("Ingrese un email valido"),
  professionalName: z.string().min(1, "Ingrese el nombre visible"),
  professionalRole: z.string().min(1, "Ingrese el cargo o profesion"),
})

type ClinicFormData = z.infer<typeof clinicSchema>

export function ClinicForm() {
  const { clinic, currentUser, updateClinic, updateCurrentUser } = useClinic()
  const supabaseEnabled = isSupabaseConfigured()
  const [logoPreview, setLogoPreview] = useState(clinic.logo || "")
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const specialty = getClinicSpecialtyConfig(clinic.clinicType)

  const form = useForm<ClinicFormData>({
    resolver: zodResolver(clinicSchema),
    defaultValues: {
      name: clinic.name,
      address: clinic.address,
      phone: clinic.phone,
      email: clinic.email,
      professionalName: currentUser.name,
      professionalRole: currentUser.role,
    },
  })

  useEffect(() => {
    setLogoPreview(clinic.logo || "")
    form.reset({
      name: clinic.name,
      address: clinic.address,
      phone: clinic.phone,
      email: clinic.email,
      professionalName: currentUser.name,
      professionalRole: currentUser.role,
    })
  }, [clinic, currentUser, form])

  const handleLogoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files || files.length === 0) return

    try {
      setUploadingLogo(true)
      if (supabaseEnabled) {
        const [logoAttachment] = await uploadFilesToStorage(files, clinic.id, "clinic", "clinic-logo")
        if (!logoAttachment) {
          toast.error("Selecciona una imagen valida para el logo")
          return
        }
        setLogoPreview(logoAttachment.url)
      } else {
        const [logoAttachment] = await filesToAttachments(files, "clinic-logo")
        if (!logoAttachment || logoAttachment.type !== "image") {
          toast.error("Selecciona una imagen valida para el logo")
          return
        }
        setLogoPreview(logoAttachment.url)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar el logo")
    } finally {
      setUploadingLogo(false)
      event.target.value = ""
    }
  }

  const onSubmit = async (data: ClinicFormData) => {
    await updateClinic({
      name: data.name,
      address: data.address,
      phone: data.phone,
      email: data.email,
      logo: logoPreview || undefined,
    })
    await updateCurrentUser({ name: data.professionalName, role: data.professionalRole })
    toast.success("Datos de la clinica actualizados")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Datos de la clinica</CardTitle>
        <CardDescription>Informacion general del centro y datos base de acceso.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <AsyncForm onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2">
              <div>
                <p className="text-sm font-medium">Especialidad asignada</p>
                <p className="text-xs text-muted-foreground">
                  Este valor define qué módulos y textos ve la clínica al ingresar.
                </p>
              </div>
              <Badge variant="secondary">{specialty.label}</Badge>
            </div>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre de la clinica</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-col gap-2">
              <FormLabel>Logo de la clinica</FormLabel>
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
                  {logoPreview ? (
                    <Image unoptimized width={192} height={192} src={logoPreview} alt="Logo de la clinica" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-xs text-muted-foreground">Sin logo</span>
                  )}
                </div>
                <Input type="file" accept="image/*" onChange={handleLogoChange} disabled={uploadingLogo} />
              </div>
              <p className="text-xs text-muted-foreground">
                {uploadingLogo ? "Subiendo logo..." : "Sube una imagen para personalizar la cabecera de la clinica."}
              </p>
            </div>
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Direccion</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Telefono</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="professionalName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre visible en el panel</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="professionalRole"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cargo o profesion</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex justify-end pt-2">
              <Button type="submit">Guardar cambios</Button>
            </div>
          </AsyncForm>
        </Form>
      </CardContent>
    </Card>
  )
}
