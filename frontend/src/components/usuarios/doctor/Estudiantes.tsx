import React, { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '../DashboardLayout';
import { clinicaApi } from '../../../services/clinicaApi';
import type { Persona } from '../../../services/clinicaApi';
import { catalogoApi } from '../../../services/catalogoApi';
import type { EstadoSolicitud, Solicitud } from '../../../services/catalogoApi';
import { useCurrentUserName } from '../../../hooks/useCurrentUser';
import './DoctorPages.css';

type TabEstudiante = 'todos' | 'activo' | 'inactivo';

function nombreCompleto(estudiante: Persona): string {
  return estudiante.nombreCompleto || `${estudiante.nombre}${estudiante.apellido ? ` ${estudiante.apellido}` : ''}`;
}

function normalizar(valor: string | null | undefined): string {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function semestreTexto(estudiante: Persona): string {
  return estudiante.semestre ? `Semestre ${estudiante.semestre}` : 'Sin semestre registrado';
}

const DoctorEstudiantes: React.FC = () => {
  const userName = useCurrentUserName('Docente');
  const [estudiantes, setEstudiantes] = useState<Persona[]>([]);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<TabEstudiante>('todos');
  const [semestreFiltro, setSemestreFiltro] = useState('');
  const [detalle, setDetalle] = useState<Persona | null>(null);
  const [procesando, setProcesando] = useState<number | null>(null);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      try {
        const [estudiantesData, solicitudesData] = await Promise.all([
          clinicaApi.estudiantes(),
          catalogoApi.solicitudes({ estado: 'pendiente' }),
        ]);
        if (!activo) return;
        setEstudiantes(estudiantesData);
        setSolicitudes(solicitudesData);
      } catch {
        if (activo) setError('No fue posible cargar los estudiantes y sus solicitudes.');
      } finally {
        if (activo) setCargando(false);
      }
    };
    cargar();
    return () => {
      activo = false;
    };
  }, []);

  const semestresDisponibles = useMemo(() => {
    const set = new Set(estudiantes.map((e) => e.semestre || 'Sin semestre'));
    return Array.from(set).sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return a.localeCompare(b, 'es');
    });
  }, [estudiantes]);

  const pendientesPorEstudiante = useMemo(() => {
    const mapa = new Map<number, number>();
    for (const solicitud of solicitudes) {
      const destino = estudiantes.find(
        (e) =>
          (solicitud.estudianteId !== null && e.id === solicitud.estudianteId) ||
          (solicitud.estudianteId === null && normalizar(nombreCompleto(e)) === normalizar(solicitud.estudiante)),
      );
      if (!destino) continue;
      mapa.set(destino.id, (mapa.get(destino.id) || 0) + 1);
    }
    return mapa;
  }, [solicitudes, estudiantes]);

  const filtered = estudiantes.filter((estudiante) => {
    const texto = [
      nombreCompleto(estudiante),
      estudiante.codigo || '',
      estudiante.semestre || '',
      estudiante.carrera || '',
      estudiante.grupo || '',
      estudiante.email || '',
      estudiante.telefono || '',
    ]
      .join(' ')
      .toLowerCase();
    const matchesSearch = texto.includes(searchTerm.toLowerCase());
    const matchesSemestre = !semestreFiltro || (estudiante.semestre || 'Sin semestre') === semestreFiltro;
    if (!matchesSearch || !matchesSemestre) return false;
    if (activeTab === 'todos') return true;
    return estudiante.estado === activeTab;
  });

  const grupos = useMemo(() => {
    const mapa = new Map<string, Persona[]>();
    for (const estudiante of filtered) {
      const clave = estudiante.semestre || 'Sin semestre';
      const lista = mapa.get(clave) || [];
      lista.push(estudiante);
      mapa.set(clave, lista);
    }
    return Array.from(mapa.entries()).sort(([a], [b]) => {
      const na = Number(a);
      const nb = Number(b);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return a.localeCompare(b, 'es');
    });
  }, [filtered]);

  const solicitudesVisibles = useMemo(
    () => solicitudes.filter((s) => !semestreFiltro || (s.semestre || 'Sin semestre') === semestreFiltro),
    [solicitudes, semestreFiltro],
  );

  const cambiarEstado = async (solicitud: Solicitud, estado: EstadoSolicitud) => {
    setProcesando(solicitud.id);
    setError(null);
    try {
      await catalogoApi.cambiarEstadoSolicitud(solicitud.id, estado);
      setSolicitudes((prev) => prev.filter((s) => s.id !== solicitud.id));
    } catch {
      setError('No fue posible actualizar la solicitud de insumos.');
    } finally {
      setProcesando(null);
    }
  };

  return (
    <DashboardLayout userType="doctor" userName={userName}>
      <div className="doctor-page-container">
        <div className="page-header">
          <h1>Estudiantes Asignados</h1>
        </div>

        {error && <div className="empty-state">{error}</div>}

        <div className="filter-container">
          <div className="tabs">
            <button className={`tab ${activeTab === 'todos' ? 'active' : ''}`} onClick={() => setActiveTab('todos')}>Todos</button>
            <button className={`tab ${activeTab === 'activo' ? 'active' : ''}`} onClick={() => setActiveTab('activo')}>Activos</button>
            <button className={`tab ${activeTab === 'inactivo' ? 'active' : ''}`} onClick={() => setActiveTab('inactivo')}>Inactivos</button>
          </div>
          <select className="doctor-select" value={semestreFiltro} onChange={(e) => setSemestreFiltro(e.target.value)}>
            <option value="">Todos los semestres</option>
            {semestresDisponibles.map((semestre) => (
              <option key={semestre} value={semestre}>{semestre === 'Sin semestre' ? semestre : `Semestre ${semestre}`}</option>
            ))}
          </select>
          <div className="search-box">
            <span className="material-icons">search</span>
            <input type="text" placeholder="Buscar estudiante..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>
        </div>

        <div className="doctor-panel">
          <h2>
            <span className="material-icons">assignment</span>
            Solicitudes de insumos pendientes ({solicitudesVisibles.length})
          </h2>
          {solicitudesVisibles.length === 0 ? (
            <p className="doctor-email">No hay solicitudes pendientes para validar.</p>
          ) : (
            <div className="doctor-solicitudes">
              {solicitudesVisibles.map((solicitud) => (
                <div key={solicitud.id} className="doctor-solicitud">
                  <div className="doctor-solicitud-info">
                    <strong>{solicitud.estudiante}</strong>
                    <span>
                      {solicitud.material} · {solicitud.cantidad} {solicitud.cantidadTexto ? `(${solicitud.cantidadTexto})` : ''}
                    </span>
                    <span>
                      {solicitud.procedimiento || 'Sin procedimiento'}
                      {solicitud.semestre ? ` · ${solicitud.semestre}` : ''} · {solicitud.fecha}
                    </span>
                  </div>
                  <div className="doctor-solicitud-actions">
                    <button
                      className="doctor-btn aprobar"
                      disabled={procesando === solicitud.id}
                      onClick={() => void cambiarEstado(solicitud, 'aprobado')}
                    >
                      <span className="material-icons">check</span>
                      Aprobar
                    </button>
                    <button
                      className="doctor-btn rechazar"
                      disabled={procesando === solicitud.id}
                      onClick={() => void cambiarEstado(solicitud, 'rechazado')}
                    >
                      <span className="material-icons">close</span>
                      Rechazar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {cargando && <div className="empty-state">Cargando datos reales...</div>}
        {!cargando && filtered.length === 0 && (
          <div className="empty-state">No hay estudiantes registrados para este filtro.</div>
        )}

        {!cargando && grupos.map(([semestre, lista]) => (
          <div key={semestre} className="doctor-semestre-group">
            <h2 className="doctor-semestre-title">
              <span className="material-icons">group</span>
              {semestre === 'Sin semestre' ? semestre : `Semestre ${semestre}`}
              <span className="status-badge">{lista.length}</span>
            </h2>
            <div className="doctor-grid">
              {lista.map((estudiante) => {
                const pendientes = pendientesPorEstudiante.get(estudiante.id) || 0;
                return (
                  <div key={estudiante.id} className={`doctor-card ${estudiante.estado || ''}`}>
                    <div className={`doctor-avatar ${estudiante.estado === 'inactivo' ? 'inactivo' : ''}`}>
                      {nombreCompleto(estudiante).charAt(0)}
                    </div>
                    <div className="doctor-info">
                      <h3>{nombreCompleto(estudiante)}</h3>
                      <p className="doctor-especialidad">{estudiante.codigo || 'Sin código'}</p>
                      <p className="doctor-email">{semestreTexto(estudiante)} · {estudiante.telefono || 'Sin teléfono'}</p>
                      <div className="doctor-meta">
                        <span className="doctor-pacientes">
                          <span className="material-icons">inventory_2</span>
                          {pendientes} pendiente(s)
                        </span>
                        <span className={`status-badge ${estudiante.estado || ''}`}>
                          {estudiante.estado || 'Sin estado'}
                        </span>
                      </div>
                    </div>
                    <div className="doctor-actions">
                      <button className="quick-action-btn small" onClick={() => setDetalle(estudiante)}>
                        <span className="material-icons">visibility</span>
                        <span>Ver</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {detalle && (
          <div className="modal-overlay" onClick={() => setDetalle(null)}>
            <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="doctor-estudiante-detalle-titulo" onClick={(event) => event.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h2 id="doctor-estudiante-detalle-titulo">{nombreCompleto(detalle)}</h2>
                  <p className="doctor-email">{detalle.codigo || 'Sin código'} · {semestreTexto(detalle)}</p>
                </div>
                <button className="close-button" onClick={() => setDetalle(null)} aria-label="Cerrar detalle">
                  <span className="material-icons">close</span>
                </button>
              </div>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label>Carrera</label>
                    <strong>{detalle.carrera || 'No registrada'}</strong>
                  </div>
                  <div className="form-group">
                    <label>Grupo</label>
                    <strong>{detalle.grupo || 'No registrado'}</strong>
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Turno</label>
                    <strong>{detalle.turno || 'No registrado'}</strong>
                  </div>
                  <div className="form-group">
                    <label>Estado</label>
                    <span className={`status-badge ${detalle.estado || ''}`}>{detalle.estado || 'Sin estado'}</span>
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Email</label>
                    <strong>{detalle.email || 'No registrado'}</strong>
                  </div>
                  <div className="form-group">
                    <label>Teléfono</label>
                    <strong>{detalle.telefono || 'No registrado'}</strong>
                  </div>
                </div>

                <div className="section-heading">Solicitudes de insumos pendientes</div>
                {solicitudes.filter((solicitud) => (
                  (solicitud.estudianteId !== null && solicitud.estudianteId === detalle.id) ||
                  (solicitud.estudianteId === null && normalizar(solicitud.estudiante) === normalizar(nombreCompleto(detalle)))
                )).length === 0 ? (
                  <p className="doctor-email">Sin solicitudes pendientes.</p>
                ) : (
                  <ul className="ext-list">
                    {solicitudes
                      .filter((solicitud) => (
                        (solicitud.estudianteId !== null && solicitud.estudianteId === detalle.id) ||
                        (solicitud.estudianteId === null && normalizar(solicitud.estudiante) === normalizar(nombreCompleto(detalle)))
                      ))
                      .map((solicitud) => (
                        <li key={solicitud.id} className="ext-list-item">
                          <span className="ext-list-icon"><span className="material-icons">inventory_2</span></span>
                          <div className="ext-list-body">
                            <strong>{solicitud.material}</strong>
                            <span>{solicitud.cantidad} {solicitud.cantidadTexto ? `(${solicitud.cantidadTexto})` : ''}</span>
                            <span>{solicitud.procedimiento || 'Sin procedimiento'} · {solicitud.fecha}</span>
                          </div>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
              <div className="modal-footer">
                <button className="cancel-button" onClick={() => setDetalle(null)}>Cerrar</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default DoctorEstudiantes;
