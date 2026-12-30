# Base de datos

## Cambios nuevos

Todo cambio de esquema va en `supabase/migrations/`, con la fecha en el nombre (`AAAAMMDD_descripcion.sql`). Se corre a mano en Supabase > SQL Editor, en orden de fecha, **antes** de publicar el código que lo usa.

Si la app empieza a usar una columna nueva, agregarla también a `docs/verificar-columnas.sql`. La app ya no descarta campos cuando falta una columna: el guardado falla con un error.

## Scripts anteriores

Los `.sql` sueltos de `docs/` son el historial de cómo se armó la base. No tienen un orden registrado y **no alcanzan como receta para crear una base nueva**: no usarlos para eso sin probarlos primero en un proyecto vacío.

Pendiente: exportar el esquema real de producción (`supabase db dump --schema public`) y guardarlo como migración inicial. Con eso se puede recrear la base y archivar los scripts sueltos.

## Verificación

`docs/verificar-columnas.sql` es de solo lectura y lista las columnas que la app usa y no existen en la base.
