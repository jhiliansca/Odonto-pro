const API_BASE = (
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:3001'
).replace(/\/api$/, '');

export interface LineaHoja {
  id: number;
  hojaId: number;
  hito: string | null;
  tratamiento: string;
  insumo: string;
  materialId: number | null;
  material: string | null;
  materialUnidad: string | null;
  cantidad: number;
  unidad: string | null;
  autorizado: boolean;
  fechaAutorizacion: string | null;
  fechaAutorizacionISO: string | null;
  despachado: boolean;
  fechaDespacho: string | null;
  fechaDespachoISO: string | null;
  esExtra: boolean;
  orden: number;
}

export interface HojaControl {
  id: number;
  docenteId: number;
  docente: string;
  estudianteId: number;
  estudiante: string;
  codigo: string | null;
  asignaturaId: number | null;
  asignatura: string | null;
  semestreId: number | null;
  semestre: string | null;
  procedimientoId: number | null;
  procedimiento: string | null;
  gestion: string;
  solvencia: 'solvente' | 'no_solvente' | 'pendiente';
  estado: 'borrador' | 'autorizada' | 'despachada';
  fecha: string;
  fechaISO: string;
  solvenciaDetalle?: {
    solvente: boolean;
    semestreCompleto: boolean;
    aprobados: number;
    hitos: { hitoId: number; numero: number; etiqueta: string; aprobado: boolean }[];
  };
  lineas?: LineaHoja[];
}

export interface CrearHojaPayload {
  docenteId: number;
  estudianteId: number;
  asignaturaId?: number | null;
  semestreId?: number | null;
  procedimientoId?: number | null;
  gestion?: string;
  hito?: string;
  tratamiento?: string;
  lineas?: Array<{
    hito?: string;
    tratamiento?: string;
    insumo?: string;
    materialId?: number | null;
    cantidad?: number;
    unidad?: string | null;
    esExtra?: boolean;
    orden?: number;
  }>;
}

interface QueryParams {
  [clave: string]: string | number | boolean | undefined | null;
}

async function request<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await fetch(`${API_BASE}${ruta}`, {
    ...opciones,
    headers: { 'Content-Type': 'application/json', ...(opciones.headers || {}) },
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
  if (respuesta.status === 204) return undefined as T;
  return respuesta.json() as Promise<T>;
}

function query(params: QueryParams = {}): string {
  const buscador = new URLSearchParams();
  Object.entries(params).forEach(([clave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== '') {
      buscador.set(clave, String(valor));
    }
  });
  const texto = buscador.toString();
  return texto ? `?${texto}` : '';
}

export const hojaControlApi = {
  listar: (filtros: Partial<{ docenteId: number; estudianteId: number; semestreId: number }> = {}) =>
    request<HojaControl[]>(`/api/hoja-control${query(filtros as QueryParams)}`),
  obtener: (id: number) => request<HojaControl>(`/api/hoja-control/${id}`),
  crear: (datos: CrearHojaPayload) =>
    request<HojaControl>('/api/hoja-control', { method: 'POST', body: JSON.stringify(datos) }),
  agregarLinea: (hojaId: number, datos: { insumo?: string; materialId?: number; cantidad?: number; unidad?: string; hito?: string; tratamiento?: string; esExtra?: boolean }) =>
    request<LineaHoja>(`/api/hoja-control/${hojaId}/lineas`, {
      method: 'POST',
      body: JSON.stringify(datos),
    }),
  actualizarLinea: (hojaId: number, lineaId: number, datos: { insumo?: string; materialId?: number | null; cantidad?: number; unidad?: string; hito?: string; tratamiento?: string }) =>
    request<LineaHoja>(`/api/hoja-control/${hojaId}/lineas/${lineaId}`, {
      method: 'PATCH',
      body: JSON.stringify(datos),
    }),
  autorizar: (hojaId: number, lineaId: number) =>
    request<HojaControl>(`/api/hoja-control/${hojaId}/lineas/${lineaId}/autorizar`, { method: 'PATCH' }),
  despachar: (hojaId: number, lineaId: number, usuario?: string) =>
    request<HojaControl>(`/api/hoja-control/${hojaId}/lineas/${lineaId}/despachar`, {
      method: 'PATCH',
      body: JSON.stringify({ usuario }),
    }),
  eliminarLinea: (hojaId: number, lineaId: number) =>
    request<void>(`/api/hoja-control/${hojaId}/lineas/${lineaId}`, { method: 'DELETE' }),
  eliminar: (hojaId: number) =>
    request<void>(`/api/hoja-control/${hojaId}`, { method: 'DELETE' }),
};

export { API_BASE };
