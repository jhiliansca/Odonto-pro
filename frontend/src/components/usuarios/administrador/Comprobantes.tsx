import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import DashboardLayout from '../DashboardLayout';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import { solvenciaApi } from '../../../services/solvenciaApi';
import type { Comprobante, EstadoComprobante } from '../../../services/solvenciaApi';
import '../RoleExtra.css';

const formatoNumero = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const etiquetasEstado: Record<EstadoComprobante, string> = {
  pendiente: 'Pendiente',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
};

const clasesEstado: Record<EstadoComprobante, string> = {
  pendiente: 'pendiente',
  aprobado: 'confirmada',
  rechazado: 'no_pagado',
};

function mensajeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado al consultar los comprobantes.';
}

function formatearMonto(valor: number): string {
  const numero = Number(valor);
  return `Bs ${formatoNumero.format(Number.isFinite(numero) ? numero : 0)}`;
}

const AdminComprobantes = () => {
  const user = useCurrentUser();
  const revisadoPor = user?.id ?? 0;

  const [comprobantes, setComprobantes] = useState<Comprobante[]>([]);
  const [filtro, setFiltro] = useState<'todos' | EstadoComprobante>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');
  const [notificacion, setNotificacion] = useState('');

  const [revision, setRevision] = useState<Comprobante | null>(null);
  const [observaciones, setObservaciones] = useState('');
  const [procesando, setProcesando] = useState<EstadoComprobante | null>(null);

  const cargar = useCallback(async () => {
    setActualizando(true);
    setError('');
    try {
      const datos = await solvenciaApi.comprobantes();
      setComprobantes(datos);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setActualizando(false);
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const resumen = useMemo(
    () => ({
      total: comprobantes.length,
      pendientes: comprobantes.filter((c) => c.estado === 'pendiente').length,
      aprobados: comprobantes.filter((c) => c.estado === 'aprobado').length,
      rechazados: comprobantes.filter((c) => c.estado === 'rechazado').length,
      montoAprobado: comprobantes
        .filter((c) => c.estado === 'aprobado')
        .reduce((total, c) => total + Number(c.monto || 0), 0),
    }),
    [comprobantes],
  );

  const filtrados = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    return comprobantes.filter((c) => {
      const coincideEstado = filtro === 'todos' || c.estado === filtro;
      const coincideTexto =
        !termino ||
        c.estudiante.toLowerCase().includes(termino) ||
        (c.codigo || '').toLowerCase().includes(termino) ||
        (c.hito || '').toLowerCase().includes(termino);
      return coincideEstado && coincideTexto;
    });
  }, [comprobantes, filtro, busqueda]);

  const abrirRevision = (comprobante: Comprobante) => {
    setRevision(comprobante);
    setObservaciones(comprobante.observaciones || '');
    setNotificacion('');
  };

  const revisar = async (estado: EstadoComprobante) => {
    if (!revision) return;
    setProcesando(estado);
    setError('');
    try {
      await solvenciaApi.revisarComprobante(revision.id, {
        estado,
        revisadoPor,
        observaciones: observaciones.trim() || undefined,
      });
      setRevision(null);
      setNotificacion(
        estado === 'aprobado' ? 'Comprobante aprobado correctamente.' : 'Comprobante rechazado.',
      );
      await cargar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setProcesando(null);
    }
  };

  return (
    <DashboardLayout userType="administrador" userName={user?.nombreCompleto || 'Administrador'}>
      <div className="ext-page">
        <div className="ext-header">
          <div>
            <h1>Comprobantes de Solvencia</h1>
            <p className="ext-sub">Revisa, aprueba o rechaza los comprobantes de pago enviados por los estudiantes.</p>
          </div>
          <div className="ext-actions">
            <button className="add-button" onClick={() => void cargar()} disabled={actualizando}>
              <span className="material-icons">refresh</span>
              {actualizando ? 'Actualizando...' : 'Actualizar'}
            </button>
          </div>
        </div>

        {error && (
          <div className="ext-form-note">
            <span className="material-icons">error_outline</span>
            <span>{error}</span>
          </div>
        )}
        {notificacion && (
          <div className="ext-form-note">
            <span className="material-icons">check_circle</span>
            <span>{notificacion}</span>
          </div>
        )}

        <div className="ext-stats">
          <div className="ext-stat" style={{ '--stat-color': '#f59e0b' } as CSSProperties}>
            <span className="ext-stat-icon"><span className="material-icons">pending_actions</span></span>
            <div><strong>{resumen.pendientes}</strong><span>Pendientes</span></div>
          </div>
          <div className="ext-stat" style={{ '--stat-color': '#16a34a' } as CSSProperties}>
            <span className="ext-stat-icon"><span className="material-icons">verified</span></span>
            <div><strong>{resumen.aprobados}</strong><span>Aprobados</span></div>
          </div>
          <div className="ext-stat" style={{ '--stat-color': '#dc2626' } as CSSProperties}>
            <span className="ext-stat-icon"><span className="material-icons">cancel</span></span>
            <div><strong>{resumen.rechazados}</strong><span>Rechazados</span></div>
          </div>
          <div className="ext-stat" style={{ '--stat-color': '#7c3aed' } as CSSProperties}>
            <span className="ext-stat-icon"><span className="material-icons">payments</span></span>
            <div><strong>{formatearMonto(resumen.montoAprobado)}</strong><span>Monto aprobado</span></div>
          </div>
        </div>

        <div className="ext-card">
          <div className="ext-card-head">
            <div>
              <h2>Todos los comprobantes</h2>
              <p>{resumen.total} comprobantes registrados.</p>
            </div>
            <div className="ext-actions">
              <div className="search-box">
                <span className="material-icons">search</span>
                <input
                  type="text"
                  placeholder="Buscar estudiante o hito..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
              </div>
              <select
                className="ext-select"
                value={filtro}
                onChange={(e) => setFiltro(e.target.value as 'todos' | EstadoComprobante)}
                aria-label="Filtrar por estado"
              >
                <option value="todos">Todos los estados</option>
                <option value="pendiente">Pendientes</option>
                <option value="aprobado">Aprobados</option>
                <option value="rechazado">Rechazados</option>
              </select>
            </div>
          </div>

          {cargando ? (
            <div className="ext-empty">
              <span className="material-icons">hourglass_empty</span>
              <h3>Cargando comprobantes</h3>
            </div>
          ) : (
            <div className="ext-table-wrap">
              <table className="ext-table">
                <thead>
                  <tr>
                    <th>Estudiante</th>
                    <th>Hito</th>
                    <th>Monto</th>
                    <th>Fecha</th>
                    <th>Estado</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {filtrados.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="ext-empty">
                          <span className="material-icons">inbox</span>
                          <h3>Sin comprobantes</h3>
                          <p>No hay comprobantes que coincidan con los filtros.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filtrados.map((comprobante) => (
                      <tr key={comprobante.id}>
                        <td>
                          <div className="ext-name">
                            <span className="ext-avatar">
                              <span className="material-icons" style={{ fontSize: '1rem' }}>person</span>
                            </span>
                            <div>
                              <strong>{comprobante.estudiante}</strong>
                              <span>{comprobante.codigo || 'Sin código'}</span>
                            </div>
                          </div>
                        </td>
                        <td className="ext-muted">
                          {comprobante.hito || (comprobante.alcance === 'semestre' ? 'Semestre completo' : '—')}
                        </td>
                        <td className="ext-strong">{formatearMonto(comprobante.monto)}</td>
                        <td className="ext-muted">{comprobante.fecha}</td>
                        <td>
                          <span className={`ext-pill ${clasesEstado[comprobante.estado]}`}>
                            {etiquetasEstado[comprobante.estado]}
                          </span>
                        </td>
                        <td>
                          <div className="ext-actions-cell">
                            <button className="view-all-button" onClick={() => abrirRevision(comprobante)}>
                              Revisar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {revision && (
          <div className="modal-overlay">
            <div className="modal-content" style={{ maxWidth: 760 }}>
              <div className="modal-header">
                <div>
                  <h2>{revision.estudiante}</h2>
                  <p className="ext-sub" style={{ marginTop: '0.2rem' }}>
                    {revision.hito || 'Semestre completo'} · {formatearMonto(revision.monto)} · {revision.fecha}
                  </p>
                </div>
                <button className="close-button" onClick={() => setRevision(null)}>
                  <span className="material-icons">close</span>
                </button>
              </div>
              <div className="modal-body">
                <div className="ext-card">
                  <div className="ext-card-head">
                    <div><h2>Imagen del comprobante</h2></div>
                  </div>
                  <img
                    src={revision.imagen}
                    alt="Comprobante de pago"
                    style={{ maxWidth: '100%', borderRadius: 10, maxHeight: '55vh', objectFit: 'contain' }}
                  />
                </div>
                <div className="form-group" style={{ marginTop: '1rem' }}>
                  <label htmlFor="rev-observaciones">Observaciones</label>
                  <input
                    id="rev-observaciones"
                    type="text"
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    placeholder="Motivo o comentario de la revisión"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="cancel-button" onClick={() => setRevision(null)}>
                  Cerrar
                </button>
                <button
                  type="button"
                  className="cancel-button"
                  style={{ background: '#fee2e2', color: '#b91c1c' }}
                  disabled={procesando !== null}
                  onClick={() => void revisar('rechazado')}
                >
                  {procesando === 'rechazado' ? 'Rechazando...' : 'Rechazar'}
                </button>
                <button
                  type="button"
                  className="submit-button"
                  disabled={procesando !== null}
                  onClick={() => void revisar('aprobado')}
                >
                  {procesando === 'aprobado' ? 'Aprobando...' : 'Aprobar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default AdminComprobantes;
