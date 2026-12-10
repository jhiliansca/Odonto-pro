const API_BASE = (
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:3001'
).replace(/\/api$/, '');

export interface ActividadPanel {
  id: number;
  usuario: string;
  accion: string;
  icono: string;
  fecha: string;
}

export interface PanelAdmin {
  inventario: {
    materiales: number;
    agotados: number;
    stockBajo: number;
    valorTotal: number;
    lotesPorVencer: number;
    lotesVencidos: number;
  };
  solicitudes: { pendientes: number; total: number };
  comprobantes: { pendientes: number; aprobados: number; rechazados: number; montoAprobado: number };
  usuarios: { total: number; administradores: number; docentes: number; estudiantes: number; activos: number };
  citas: { total: number; pendientes: number; hoy: number };
  pagos: { pendientes: number; verificado: number };
  hojas: { total: number; borradores: number; autorizadas: number; despachadas: number };
  actividad: ActividadPanel[];
}

export interface PanelDocente {
  hojas: { total: number; borradores: number; autorizadas: number; despachadas: number };
  comprobantes: { pendientes: number; aprobados: number };
  estudiantes: { total: number };
}

async function request<T>(ruta: string): Promise<T> {
  const respuesta = await fetch(`${API_BASE}${ruta}`, {
    headers: { 'Content-Type': 'application/json' },
  });
  if (!respuesta.ok) {
    let mensaje = `Error HTTP ${respuesta.status}`;
    try {
      const cuerpo = await respuesta.json();
      mensaje = cuerpo.error || mensaje;
    } catch {
      // respuesta sin cuerpo JSON
    }
    throw new Error(mensaje);
  }
  return respuesta.json() as Promise<T>;
}

export const panelApi = {
  admin: () => request<PanelAdmin>('/api/panel/admin'),
  docente: (docenteId: number) => request<PanelDocente>(`/api/panel/docente/${docenteId}`),
};

export { API_BASE };
