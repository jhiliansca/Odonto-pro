ODONTO - PRO


Otros comandos (disponibles desde la raíz):

```bash
npm run build
npm run lint
npm test
npm run db:setup
npm run db:ensure
npm run db:seed
npm run db:users
npm run db:operativos
npm run db:demo
npm run db:schema
```

## Cuentas iniciales

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Administrador | `admin@odontopro.local` | `Admin123!` |
| Docente | `docente@odontopro.local` | `Docente123!` |
| Estudiante | `estudiante@odontopro.local` | `Estudiante123!` |
| Recepcionista | `recepcionista@odontopro.local` | `Recepcion123!` |
| Inventario | `inventario@odontopro.local` | `Inventario123!` |
| Proveedor | `proveedor@odontopro.local` | `Proveedor123!` |

Roles del sistema: `administrador`, `docente`, `recepcionista`, `estudiante`, `inventario` y `proveedor` (el rol `cajero` fue retirado). Además se siembran docentes de especialidad (`docente.endodoncia@`, `docente.periodoncia@`, `docente.cirugia@`, `docente.operatoria@`) y estudiantes `estudiante2@`…`estudiante10@` con los mismos sufijos de contraseña por rol.

Las contraseñas se guardan con `crypto.scryptSync` (`scrypt:salt:hash`). El login real consume `POST /api/auth/login`.

## Datos reales cargados

- 157 procedimientos
- 101 materiales únicos
- 27 asignaturas
- 5 semestres
- 921 relaciones procedimiento-material

Los datos demo (`npm run db:demo`) incluyen hitos de pago por semestre, comprobantes de estudiantes (pendientes/aprobados/rechazados) y hojas de control de insumos. El rol `estudiante` dispone de código único (`EST-2026-0001`…) para sus trámites de solvencia.

Stock y precios arrancan en `0` porque la fuente no los contiene; se cargan desde la interfaz y se persisten en MySQL. Pacientes, citas, tratamientos e historial arrancan vacíos y se registran desde la UI.

## API principal

- `/api/catalogo/*`: catálogo real de insumos y movimientos
- `/api/auth/*`: login, registro y usuarios por rol
- `/api/clinica/*`: pacientes, citas, tratamientos, historial y actividad
- `/api/academico/*`: cursos, módulos, prácticas, insumos y pagos
- `/api/solvencia/*`: hitos de pago, comprobantes, estado de solvencia y estudiantes
- `/api/hoja-control/*`: hojas de control de insumos (autorizar/despachar con descuento de stock)
- `/api/panel/*`: métricas de los dashboards de administrador y docente
- `/api/inventario/analitica/grafana`: configuración del panel de Grafana

## Solvencia y hoja de control

- El administrador gestiona los **hitos de pago** por semestre en *Configuración → Hitos de pago* (`POST/PATCH/DELETE /api/solvencia/hitos`).
- El estudiante sube comprobantes (imagen en base64) por hito o por semestre; el administrador los revisa y aprueba/rechaza en *Comprobantes*.
- Un estudiante es **solvente** cuando todos los hitos activos de su semestre están aprobados (o tiene un comprobante de alcance `semestre` aprobado).
- El docente crea una **hoja de control** desde un procedimiento en *Hoja de control*; cada línea solo puede autorizarse si el estudiante está solvente, y al despacharse descuenta el stock y registra un movimiento `SALIDA`.
- Estados de la hoja: `borrador → autorizada → despachada`.

## Grafana

El tablero `backend/grafana/dashboard_odonto_inventario.json` usa UID `odonto-inv-real` y consulta `OdontoproDB`. Las credenciales de Grafana permanecen solo en `backend/.env` y se proxyan desde el backend.
