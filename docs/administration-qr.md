# Administración, solicitudes QR y WhatsApp

La renovación en este sistema es una nueva compra de cuponera. Los planes actuales no tienen vencimiento por fecha: las sesiones se vinculan a cada pago/cuponera. Comprar otra no modifica las anteriores. También se pueden ofrecer sesiones individuales, evaluaciones y controles del catálogo existente.

## Instalación

1. Instalar dependencias con `pnpm install`.
2. Revisar y aplicar `supabase/migrations/20261222_clinic_administration.sql` una vez, primero en una base de ensayo. Requiere las tablas existentes y las ampliaciones de `docs/billing-plans.sql`, `docs/payment-packages.sql`, `docs/branches.sql`, `docs/payments-card-type.sql` y la columna `profiles.is_active`. **No ejecutar completo `docs/auth-operations.sql`: contiene ejemplos que cambian estados de usuarios.**
3. Configurar `SUPABASE_SERVICE_ROLE_KEY` solamente en el servidor, además de las variables públicas de Supabase ya usadas. El servidor valida sesión, membresía de la clínica y perfil activo.
4. Publicar y entrar en Administración. En clínicas sin configuración guardada se habilitan automáticamente ambos formularios y se seleccionan todos los planes activos utilizables (cuponeras de al menos dos sesiones). Usan las sucursales activas existentes. Los datos de transferencia quedan vacíos para completarlos luego en Formularios QR; no hace falta guardar para usar los valores iniciales. Las preferencias ya guardadas se respetan, incluso si deshabilitan los formularios. Los planes creados después se seleccionan desde Formularios QR.
5. Descargar los QR desde el dominio publicado. Probar alta, renovación, transferencia, rechazo y doble aprobación antes de imprimirlos.

No se aplica esta migración automáticamente ni se configura una base remota desde la aplicación.

## Solicitudes

- `/alta-paciente/[clinicId]`: inscripción con datos de contacto, fecha de nacimiento, género y selección de plan. No recoge historia clínica ni diagnósticos.
- `/nuevo-pago/[clinicId]`: compra para paciente existente, identificado por documento durante la aprobación. El formulario no consulta ni revela fichas, deudas o antecedentes por cédula. Recepción coteja nombre, documento y teléfono.
- El catálogo fija precio y sesiones al enviar. Si cambia el precio antes de enviar, se pide recargar. Recepción ve y aprueba el precio aceptado; el plan y la sucursal deben seguir activos.
- Se cobra el importe completo. No introduce financiación ni pagos parciales, ni aplica la compra a otros pagos pendientes. Los saldos anteriores se siguen gestionando desde Pagos.
- Efectivo, transferencia y tarjeta cobrada en el POS; nunca se piden números ni credenciales de tarjeta. La transferencia exige comprobante JPG, PNG, WebP o PDF de hasta 4 MB.
- Los comprobantes quedan en un bucket privado y se consultan desde Administración mediante enlaces de cinco minutos, también después de revisar la solicitud. El pago guarda la referencia de solicitud en su descripción.
- Aprobar crea paciente cuando corresponde y pago en una transacción. Si falla cualquiera, se revierte todo. Repetir la aprobación no duplica. Los pacientes existentes se buscan por documento normalizado dentro de la clínica; duplicados ambiguos bloquean la operación.
- Hay como máximo una solicitud pendiente por documento y clínica. Límites transaccionales de 100 solicitudes por clínica/hora y 5 por documento/día. El servidor también limita el tamaño del cuerpo y valida contenido de archivos. Esto no sustituye límites de tráfico en el alojamiento.
- El personal con membresía de la clínica y perfil activo puede administrar solicitudes, igual que el patrón existente de acceso por clínica. No se introducen nuevos roles.

## WhatsApp

Plantillas por clínica y alerta con variables visibles. Se muestran pacientes activos con dos o menos sesiones restantes sumadas entre sus cuponeras pagadas, pagos pendientes o turnos programados para hoy/mañana (America/Montevideo). Para confirmar datos recientes, usar Actualizar.

Se abre WhatsApp con el mensaje preparado y se registra el contacto. **Esto no acredita envío ni entrega**; la persona confirma el envío en WhatsApp. El contacto ofrece Deshacer durante diez segundos. Las alertas se renuevan al comprar otra cuponera, cambiar las deudas o reagendar el turno. Los cambios de plantilla sin guardar bloquean la apertura. Antes de reclamar un pago hay que revisar las solicitudes QR pendientes: no se descuentan automáticamente.

Las plantillas sugeridas no incluyen diagnóstico, historia clínica ni detalles del tratamiento. Los teléfonos móviles uruguayos locales se normalizan; para otros países usar formato internacional.

## Pruebas y siguiente integración

`pnpm test:administration` ejecuta pruebas de alertas y de la migración en PostgreSQL local (PGlite), con un esquema sintético basado en los repositorios del proyecto. Cubre precios, aislamiento, permisos, reintentos, renovación, pacientes duplicados, perfiles suspendidos y rollback. No sustituye validar el esquema real y el flujo completo en una base de ensayo.

El asistente de IA todavía no está conectado. Las solicitudes guardan su identificador, estado, referencia de paciente/pago y revisión; una integración futura debe tener autenticación propia y reutilizar estas operaciones autorizadas sin entregar la clave de servicio al bot o al navegador.
