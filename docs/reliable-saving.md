# Guardado confirmado

Las mutaciones del contexto de clínica devuelven promesas. Con Supabase activo,
primero esperan la escritura y después actualizan el estado de React. Los errores
se propagan al formulario; el modo local continúa funcionando sin servidor.

Los formularios esperan esa promesa antes de cerrar, vaciar campos o anunciar
éxito. `AsyncForm`, los botones de acciones y `ConfirmDialog` bloquean envíos
repetidos mientras la operación está pendiente y presentan el error al usuario.

Pacientes, sesiones, consultas odontológicas y pagos conservan el mismo UUID al
reintentar una creación fallida con los mismos datos durante la sesión del
proveedor. Los flujos de sesión/cuponera y consulta/tratamiento/cobros/insumos
recuerdan los pasos confirmados durante la vida de la página. Los movimientos de
insumos conservan su UUID hasta confirmar también la actualización del stock.

Quitar un adjunto del formulario ya no borra inmediatamente el archivo guardado.
En pacientes y sesiones se guardan primero las referencias nuevas y luego se
retiran las anteriores. Una falla al guardar referencias conserva las anteriores.
Los adaptadores de pacientes, pagos y sesiones ya no descartan campos como
alternativa a un error por columnas faltantes: la base debe tener las migraciones
correspondientes aplicadas.

## Alcance y límites

- Los flujos con varias escrituras todavía no son transacciones de base de datos.
  Pueden quedar pasos confirmados si otro falla. Los reintentos con los mismos
  datos continúan esos pasos mientras se conserve la página; una recarga o cambiar
  el formulario pierde ese seguimiento. La atomicidad y los reintentos duraderos
  requieren una operación transaccional en el servidor.
- El stock todavía utiliza el saldo enviado por el cliente. La protección frente
  a modificaciones simultáneas desde otras sesiones queda para esa transacción.
- Los archivos subidos y luego descartados pueden quedar huérfanos. En pagos,
  retirar un adjunto de una edición conserva el archivo en Storage; su limpieza
  posterior no forma parte de este cambio.
- Una falla de Google Calendar después de crear un turno se informa como falla
  de sincronización: el turno sí está guardado en la clínica.

## Verificación

`npm run test:mutations` cubre confirmación antes de cambiar el estado, errores de
creación/edición/borrado, IDs locales inválidos, doble envío, reutilización de UUID,
continuación de pasos y conservación de documentos cuando falla su reemplazo.
Las pruebas simulan las respuestas del servidor; no reemplazan una prueba manual
contra una clínica de pruebas con sus políticas y migraciones reales.
