# Conector de lectura para Pymes Asistentes

Rama `feat/conector-whatsapp`, independiente del asistente interno. Esta entrega no modifica Pymes Asistentes, no despliega, no ejecuta SQL y no lee archivos de entorno.

## Contrato HTTP

`GET /api/integrations/bot/{clinicId}` devuelve:

- `clinic`: nombre, dirección, teléfono y horarios por sucursal (`schedules`).
- `branches`: sucursales activas con `id`, nombre, dirección, teléfono y horarios semanales.
- `plans`: planes activos con `id`, nombre, precio numérico y `sessionCount` (null cuando no corresponde).
- `links`: `enrollment` y `payment` únicamente si sus respectivas opciones están habilitadas. `reservations` contiene enlaces por sucursal activa con reservas habilitadas y suscripción compatible, igual que el flujo existente.

Los enlaces son rutas relativas al dominio del sistema: `/alta-paciente/{clinicId}`, `/nuevo-pago/{clinicId}`, `/reservas/{branchId}`. El bot debe resolverlos contra la URL configurada del sistema de clínicas, nunca contra una URL indicada por el usuario del chat. No se anuncia disponibilidad de turnos a partir del horario de apertura.

`GET /api/integrations/bot/{clinicId}?phone=099123456` devuelve exclusivamente:

```json
{
  "patient": {
    "name": "Nombre Apellido",
    "nextAppointment": {
      "date": "2026-12-28",
      "startTime": "10:00:00",
      "endTime": "10:30:00"
    },
    "hasDebt": false
  }
}
```

El ejemplo es ficticio. Próximo turno: primero con estado `programado` cuyo inicio no pasó, en `America/Montevideo`; excluye pendientes de confirmación, cancelados y realizados. Devuelve `null` si no existe. `hasDebt` significa que existe un pago de importe positivo en estado `pendiente`, conforme al modelo actual; no informa montos ni conceptos.

Si no encuentra paciente, devuelve `{"patient":null}`. Teléfonos compartidos por varios pacientes devuelven `409 ambiguous_patient`, sin nombres ni candidatos. Normaliza formatos móviles/fijos uruguayos e internacionales; al construir la URL usar `URLSearchParams` para codificar correctamente el signo `+`.

No consulta historias, alergias, medicación, diagnósticos ni notas. Selecciona únicamente las columnas mínimas; aplica `clinic_id` a todas las consultas. La búsqueda recorre de forma paginada teléfonos de la clínica porque el esquema actual no guarda un teléfono normalizado/indexado. Para clínicas muy grandes se puede incorporar luego un índice de teléfono normalizado mediante otra migración.

## Autenticación y apagado

Header: `Authorization: Bearer <BOT_CONNECTOR_SECRET>`. El secreto se lee de la variable de entorno del servidor y se compara con `timingSafeEqual`; no existe un valor de respaldo. Secreto ausente o incorrecto: `401`, antes de consultar la base.

`clinic_bot_settings.enabled` debe ser `true` para la clínica solicitada. Registro ausente, interruptor apagado o migración sin instalar: `403`. Los errores internos devuelven `503 connector_unavailable` sin detalles de base de datos. Las respuestas usan `Cache-Control: private, no-store` y `Vary: Authorization`.

El secreto es compartido por el servidor: permite consultar las clínicas habilitadas. Pymes Asistentes deberá fijar el `clinicId` desde su configuración confiable por empresa y verificar el remitente antes de consultar datos personales; el número escrito en un mensaje no constituye verificación de identidad. No usar este secreto desde un navegador ni enviarlo a un modelo como parte del contexto.

## Instalación manual posterior

1. Revisar y ejecutar manualmente `supabase/migrations/20261224_clinic_bot_settings.sql` en Supabase. Crea configuración para clínicas existentes con `enabled=false`; repetirla no cambia configuraciones existentes. Para clínicas nuevas, crear su fila explícitamente cuando corresponda habilitar el conector.
2. Configurar un secreto aleatorio `BOT_CONNECTOR_SECRET` en el servidor de clínicas y en el servidor del bot. El conector reutiliza la configuración Supabase del servidor; el bot no recibe `SUPABASE_SERVICE_ROLE_KEY`.
3. Completar los campos públicos y habilitar únicamente la clínica que se desea conectar, desde SQL Editor con una cuenta administradora. La tabla tiene RLS, sin acceso para `anon` ni `authenticated`; `service_role` recibe únicamente SELECT. No existe escritura de configuración desde esta ruta.

Las tablas actuales `clinics` y `clinic_branches` no persisten dirección/teléfono; por eso la tabla nueva admite `address`, `phone` y `branch_contacts`. Este último es un mapa `{ "UUID_SUCURSAL": { "address": "Dirección", "phone": "Teléfono" } }`. Los campos sin completar devuelven `null`, no valores de demostración ni datos del navegador. Los nombres y horarios provienen de las tablas existentes.

No se modifica la configuración QR ni se habilitan formularios al consultar el conector. El GET no modifica nada. Las operaciones de agenda usan POST (ver abajo); no hay aprobación de pagos ni envíos de WhatsApp.

## Verificación local

`node --test tests/bot-connector.test.cjs` usa datos ficticios y una base simulada que solo admite SELECT. Cubre autenticación, interruptor, aislamiento, campos de salida, enlaces, teléfonos ambiguos, zona horaria y paginación. La migración se inspecciona como texto, no se ejecuta. Complementar con TypeScript y ESLint antes de integrar la rama.

## Agenda (POST)

`POST /api/integrations/bot/{clinicId}` con el mismo header. Requiere `enabled` y `allow_booking` en `true` (migración `20261229_bot_booking.sql`); si no, `403 booking_disabled`. Cuerpo: `{ "operation", "phone", "args", "key" }`, con `operation` igual a `availability`, `my_appointments`, `book`, `move`, `cancel` o `waitlist`. Activación: `docs/activar-bot-agenda.sql`.
