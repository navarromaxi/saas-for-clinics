# Carga de datos por pantalla

El proveedor de clínica carga primero el contexto, las sucursales y el perfil. Después solicita únicamente los recursos que necesita la ruta, definidos en `lib/clinic-data-loading.ts`. Al agregar una pantalla o un formulario, incluir también sus dependencias en ese mapa.

Las consultas simultáneas del mismo recurso se comparten. Los recursos cargados se reutilizan mientras vive el proveedor; los fallidos se pueden reintentar sin repetir los exitosos. Los cambios locales siguen actualizando el estado compartido. El menú permanece disponible mientras una pantalla carga o muestra un error.

## Consultas específicas

- **Pacientes:** la lista obtiene páginas de diez registros y usa el contexto de clínica ya cargado. La ficha obtiene un paciente con sus documentos, sin descargar la lista completa.
- **Agenda:** cada semana o mes se consulta por fechas y sucursal. Las solicitudes pendientes se consultan aparte, sin restringirlas al período visible. Una modificación de turnos actualiza estas consultas. La sincronización histórica de Google obtiene los turnos de la sucursal al ejecutarse.
- **Notificaciones:** al abrir la campana se consultan hasta ocho turnos de hoy y los nombres de sus pacientes.
- **Reportes:** se consultan el período seleccionado y los seis meses de la tendencia. Para períodos antiguos se usa la unión de los intervalos, sin descargar los años intermedios. Las consultas seleccionan los campos necesarios y no descargan historias clínicas ni generan enlaces de comprobantes. El selector de mes permite consultar cualquier mes.

Las consultas acotadas de agenda y reportes recorren páginas de 500 registros con orden estable para no truncar resultados por el límite de respuesta de Supabase. Las respuestas tardías no sustituyen la consulta que el usuario está viendo.

## Validación

```sh
npm run test:data-loading
npm run test:administration
npx tsc --noEmit --incremental false
```

Las pruebas usan consultas simuladas y verifican dependencias, reutilización, reintentos, fechas, paginación y selección de campos. Para medir tiempos reales, comparar la pestaña Network con una clínica de prueba: entrada directa a Pacientes, navegación entre semanas de Agenda, cambio de período en Reportes y apertura de notificaciones.

Los módulos que todavía dependen de colecciones completas (por ejemplo, los selectores de pacientes y las métricas del inicio) siguen cargándolas al abrir esas pantallas. Este cambio no introduce migraciones de base de datos.
