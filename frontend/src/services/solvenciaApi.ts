const API_BASE = (
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:3001'
).replace(/\/api$/, '');

export type EstadoComprobante = 'pendiente' | 'aprobado' | 'rechazado';
export type AlcanceComprobante = 'hito' | 'semestre';

export interface Hito {
  id: number;
  semestreId: number;
  semestre: string;
  numero: number;
  etiqueta: string;
  monto: number;
  fechaLimite: string | null;
  fechaLimiteISO: string | null;
  duracion: string | null;
  tipo: 'induccion' | 'evaluacion';
  notaContinuaMax: number;
  notaProcesualMax: number;
  activo: number;
}

export interface Comprobante {
  id: number;
  estudianteId: number;
  estudiante: string;
  codigo: string | null;
  semestreId: number | null;
  semestre: string | null;
  hitoId: number | null;
  hito: string | null;
  hitoNumero: number | null;
  asignaturaId: number | null;
  asignatura: string | null;
  docenteId: number | null;
  docente: string | null;
  alcance: AlcanceComprobante;
  monto: number;
  imagen: string;
  estado: EstadoComprobante;
  observaciones: string | null;
  revisadoPor: number | null;
  revisadoEn: string | null;
  fecha: string;
  fechaISO: string;
  aprobado: boolean;
  pendiente: boolean;
  rechazado: boolean;
}

export interface DetalleHito {
  hitoId: number;
  numero: number;
  etiqueta: string;
  aprobado: boolean;
}

export interface SolvenciaEstado {
  solvente: boolean;
  semestreCompleto: boolean;
  aprobados: number;
  hitos: DetalleHito[];
  estudiante?: {
    id: number;
    codigo: string | null;
    semestre: string | null;
  };
}

export interface EstudianteSolvencia {
  id: number;
  nombre: string;
  codigo: string | null;
  semestre: string | null;
  email: string;
  solvente: boolean;
  semestreCompleto: boolean;
  aprobados: number;
  hitos: DetalleHito[];
}

export interface CrearComprobantePayload {  estudianteId: number;
  semestreId?: number | null;
  hitoId?: number | null;
  asignaturaId?: number | null;
  docenteId?: number | null;
  alcance: AlcanceComprobante;
  monto?: number;
  imagen: string;
  observaciones?: string;
}

export interface HitoPayload {
  semestreId: number;
  numero?: number;
  etiqueta: string;
  monto?: number;
  fechaLimite?: string | null;
  duracion?: string | null;
  tipo?: 'induccion' | 'evaluacion';
  notaContinuaMax?: number;
  notaProcesualMax?: number;
  activo?: boolean | number;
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

export const solvenciaApi = {
  hitos: (semestreId?: number) => request<Hito[]>(`/api/solvencia/hitos${query({ semestreId })}`),
  comprobantes: (filtros: Partial<{ estudianteId: number; semestreId: number; hitoId: number; estado: EstadoComprobante; docenteId: number }> = {}) =>
    request<Comprobante[]>(`/api/solvencia/comprobantes${query(filtros as QueryParams)}`),
  comprobante: (id: number) => request<Comprobante>(`/api/solvencia/comprobantes/${id}`),
  estado: (estudianteId: number, semestreId?: number, hitoId?: number) =>
    request<SolvenciaEstado>(`/api/solvencia/estado/${estudianteId}${query({ semestreId, hitoId })}`),
  estudiantes: (semestreId?: number) =>
    request<EstudianteSolvencia[]>(`/api/solvencia/estudiantes${query({ semestreId })}`),
  crearComprobante: (datos: CrearComprobantePayload) =>
    request<Comprobante>('/api/solvencia/comprobantes', {
      method: 'POST',
      body: JSON.stringify(datos),
    }),
  revisarComprobante: (id: number, datos: { estado: EstadoComprobante; revisadoPor?: number; observaciones?: string }) =>
    request<Comprobante>(`/api/solvencia/comprobantes/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify(datos),
    }),
  eliminarComprobante: (id: number) =>
    request<void>(`/api/solvencia/comprobantes/${id}`, { method: 'DELETE' }),

  crearHito: (datos: HitoPayload) =>
    request<Hito>('/api/solvencia/hitos', { method: 'POST', body: JSON.stringify(datos) }),
  actualizarHito: (id: number, datos: Partial<HitoPayload>) =>
    request<Hito>(`/api/solvencia/hitos/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),
  eliminarHito: (id: number) =>
    request<void>(`/api/solvencia/hitos/${id}`, { method: 'DELETE' }),
};

export { API_BASE };
