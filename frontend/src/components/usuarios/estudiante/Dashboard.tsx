import type { CSSProperties, FC } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../DashboardLayout';
import Card from '../Card';
import MiniBars from '../MiniBars';
import { clinicaApi } from '../../../services/clinicaApi';
import type {
  Cita,
  ClinicaResumen,
  Historial,
  Paciente,
  Tratamiento,
} from '../../../services/clinicaApi';
import { academicoApi } from '../../../services/academicoApi';
import type { Pago, Practica } from '../../../services/academicoApi';
import { catalogoApi } from '../../../services/catalogoApi';
import { solvenciaApi } from '../../../services/solvenciaApi';
import type { SolvenciaEstado } from '../../../services/solvenciaApi';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import './Dashboard.css';
import '../RoleExtra.css';

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const formatoMonto = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Detalle =
  | { tipo: 'cita'; dato: Cita }
  | { tipo: 'paciente'; dato: Paciente }
  | { tipo: 'tratamiento'; dato: Tratamiento }
  | { tipo: 'practica'; dato: Practica }
  | { tipo: 'pago'; dato: Pago };

function mensajeError(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo consultar tu información académica.';
}

function soloFecha(fecha: string): string {
  return fecha.includes('T') ? fecha.slice(0, 10) : fecha;
}

function partesFecha(fecha: string): [number, number, number] {
  const [anio, mes, dia] = soloFecha(fecha).split('-').map(Number);
  return [anio || 0, mes || 0, dia || 0];
}

function formatearFecha(fecha: string): string {
  const [anio, mes, dia] = partesFecha(fecha);
  if (!anio || !mes || !dia) return fecha;
  return `${dia} ${MESES_CORTOS[mes - 1] || ''} ${anio}`;
}

function fechaHora(fecha: string, hora: string): string {
  return `${formatearFecha(fecha)} · ${hora}`;
}

function formatearMonto(valor: number): string {
  const numero = Number(valor);
  return `Bs ${formatoMonto.format(Number.isFinite(numero) ? numero : 0)}`;
}

const EstudianteDashboard: FC = () => {
  const navigate = useNavigate();
  const user = useCurrentUser();
  const estudianteId = user?.id ?? 0;
  const userName = user?.nombreCompleto || 'Estudiante';
  const semestreNumero = Number(String(user?.semestre ?? '').replace(/\D/g, ''));

  const [resumen, setResumen] = useState<ClinicaResumen | null>(null);
  const [citas, setCitas] = useState<Cita[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [tratamientos, setTratamientos] = useState<Tratamiento[]>([]);
  const [historial, setHistorial] = useState<Historial[]>([]);
  const [practicas, setPracticas] = useState<Practica[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [solvencia, setSolvencia] = useState<SolvenciaEstado | null>(null);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState<Detalle | null>(null);

  const cargarDatos = useCallback(async () => {
    if (!estudianteId) {
      setCargando(false);
      return;
    }
    setActualizando(true);
    setError('');
    try {
      const [
        resumenData,
        citasData,
        pacientesData,
        tratamientosData,
        historialData,
        practicasData,
        pagosData,
        semestresData,
      ] = await Promise.all([
        clinicaApi.resumen({ estudianteId }),
        clinicaApi.citas({ estudianteId }),
        clinicaApi.pacientes({ estudianteId }),
        clinicaApi.tratamientos({ estudianteId }),
        clinicaApi.historial({ estudianteId }),
        academicoApi.practicas({ estudianteId }),
        academicoApi.pagos({ estudianteId }),
        catalogoApi.semestres(),
      ]);
      setResumen(resumenData);
      setCitas(citasData);
      setPacientes(pacientesData);
      setTratamientos(tratamientosData);
      setHistorial(historialData);
      setPracticas(practicasData);
      setPagos(pagosData);

      const semestre = semestresData.find((item) => item.numero === semestreNumero);
      if (semestre) {
        setSolvencia(await solvenciaApi.estado(estudianteId, semestre.id));
      } else {
        setSolvencia(null);
      }
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setActualizando(false);
      setCargando(false);
    }
  }, [estudianteId, semestreNumero]);

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  const practicasPorEstado = useMemo(() => {
    const conteo = new Map<string, number>();
    for (const practica of practicas) {
      conteo.set(practica.estado, (conteo.get(practica.estado) || 0) + 1);
    }
    return [...conteo.entries()].map(([etiqueta, valor]) => ({ etiqueta, valor }));
  }, [practicas]);

  const pagosPendientes = useMemo(
    () => pagos.filter((pago) => pago.estado === 'pendiente').length,
    [pagos],
  );
  const hitosAprobados = solvencia?.hitos.filter((hito) => hito.aprobado).length ?? 0;
  const totalHitos = solvencia?.hitos.length ?? 0;
  const solvente = solvencia?.solvente ?? false;

  const irASeccion = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderDetalle = () => {
    if (!detalle) return null;
    if (detalle.tipo === 'cita') {
      const cita = detalle.dato;
      return (
        <div className="supply-detail-info">
          <p><strong>Paciente:</strong> {cita.paciente || 'Sin nombre registrado'}</p>
          <p><strong>Tratamiento:</strong> {cita.tratamiento}</p>
          <p><strong>Fecha y hora:</strong> {fechaHora(soloFecha(cita.fecha), cita.hora)}</p>
          <p><strong>Docente:</strong> {cita.doctor || 'Sin asignar'}</p>
          <p><strong>Teléfono:</strong> {cita.telefono || 'Sin registrar'}</p>
          <p><strong>Estado:</strong> {cita.estado}</p>
        </div>
      );
    }
    if (detalle.tipo === 'paciente') {
      const paciente = detalle.dato;
      return (
        <div className="supply-detail-info">
          <p><strong>Nombre:</strong> {paciente.nombre}</p>
          <p><strong>Edad:</strong> {paciente.edad === null ? 'Sin registrar' : paciente.edad}</p>
          <p><strong>Teléfono:</strong> {paciente.telefono || 'Sin registrar'}</p>
          <p><strong>Correo:</strong> {paciente.email || 'Sin registrar'}</p>
          <p><strong>Estado:</strong> {paciente.estado}</p>
          <p><strong>Registro:</strong> {formatearFecha(paciente.created_at)}</p>
        </div>
      );
    }
    if (detalle.tipo === 'practica') {
      const practica = detalle.dato;
      return (
        <div className="supply-detail-info">
          <p><strong>Práctica:</strong> {practica.nombre}</p>
          <p><strong>Fecha:</strong> {formatearFecha(practica.fechaISO || practica.fecha)}</p>
          <p><strong>Paciente:</strong> {practica.paciente || 'Sin paciente registrado'}</p>
          <p><strong>Supervisor:</strong> {practica.supervisor || 'Sin supervisor registrado'}</p>
          <p><strong>Estado:</strong> {practica.estado}</p>
          <p><strong>Calificación:</strong> {practica.calificacion !== null ? practica.calificacion : 'Sin calificación'}</p>
          <p><strong>Detalles:</strong> {practica.detalles || 'Sin detalles registrados'}</p>
          <p><strong>Comentarios:</strong> {practica.comentarios || 'Sin comentarios registrados'}</p>
        </div>
      );
    }
    if (detalle.tipo === 'pago') {
      const pago = detalle.dato;
      return (
        <div className="supply-detail-info">
          <p><strong>Procedimiento:</strong> {pago.procedimiento || 'Sin procedimiento'}</p>
          <p><strong>Asignatura:</strong> {pago.asignatura || 'Sin asignatura'}</p>
          <p><strong>Monto:</strong> {formatearMonto(pago.monto)}</p>
          <p><strong>Estado:</strong> {pago.estado}</p>
          <p><strong>Fecha:</strong> {pago.fecha || 'Sin fecha registrada'}</p>
          <p><strong>Comprobante:</strong> {pago.comprobante || 'Sin comprobante'}</p>
          <p><strong>Estudiante:</strong> {pago.estudiante || 'Sin estudiante registrado'}</p>
        </div>
      );
    }
    const tratamiento = detalle.dato;
    return (
      <div className="supply-detail-info">
        <p><strong>Diagnóstico:</strong> {tratamiento.diagnostico}</p>
        <p><strong>Paciente:</strong> {tratamiento.paciente || 'Sin nombre registrado'}</p>
        <p><strong>Docente:</strong> {tratamiento.doctor || 'Sin asignar'}</p>
        <p><strong>Estado:</strong> {tratamiento.estado}</p>
        <p><strong>Sesiones:</strong> {tratamiento.sesiones_realizadas} de {tratamiento.sesiones}</p>
        <p><strong>Inicio:</strong> {tratamiento.fecha_inicio ? formatearFecha(tratamiento.fecha_inicio) : 'Sin registrar'}</p>
        <p><strong>Estimada:</strong> {tratamiento.fecha_estimada ? formatearFecha(tratamiento.fecha_estimada) : 'Sin registrar'}</p>
      </div>
    );
  };

  if (!user) {
    return (
      <DashboardLayout userType="estudiante" userName="Estudiante">
        <div className="estudiante-dashboard">
          <div className="ext-empty">
            <span className="material-icons">person_off</span>
            <h3>Sesión no identificada</h3>
            <p>Inicia sesión nuevamente para ver tu información académica.</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout userType="estudiante" userName={userName}>
      <div className="estudiante-dashboard" style={{ '--role-color': '#f59e0b' } as CSSProperties}>
        <div className="dashboard-header">
          <h1>Panel de Estudiante</h1>
          <div className="ext-actions">
            <div className="date-display">{new Date().toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
            <button className="add-button" onClick={() => void cargarDatos()} disabled={actualizando}>
              <span className="material-icons">refresh</span>
              {actualizando ? 'Actualizando...' : 'Actualizar'}
            </button>
          </div>
        </div>

        <div className="welcome-banner">
          <div className="welcome-message">
            <span className="welcome-badge">
              {semestreNumero ? `Semestre ${semestreNumero}` : 'Estudiante'}
              {user.codigo ? ` · ${user.codigo}` : ''}
            </span>
            <h2>Bienvenido, {userName}</h2>
            <p>Consulta tus pacientes asignados, citas, prácticas, pagos y el estado de tu solvencia semestral.</p>
          </div>
          <span className="welcome-icon material-icons">school</span>
        </div>

        {cargando ? (
          <div className="ext-empty">
            <span className="material-icons">hourglass_empty</span>
            <h3>Cargando información</h3>
            <p>Consultando tu resumen académico y clínico.</p>
          </div>
        ) : (
          <>
            {error && (
              <div className="ext-form-note">
                <span className="material-icons">error_outline</span>
                <span>{error}</span>
                <button className="view-all-button" onClick={() => void cargarDatos()}>Reintentar</button>
              </div>
            )}

            <div className="ext-form-note" style={{ borderColor: solvente ? '#16a34a' : '#f59e0b' }}>
              <span className="material-icons">{solvente ? 'verified_user' : 'pending_actions'}</span>
              <span>
                {solvente
                  ? `Estás solvente en el semestre ${semestreNumero || ''} (${hitosAprobados}/${totalHitos} hitos aprobados).`
                  : `Solvencia pendiente: ${hitosAprobados}/${totalHitos} hitos aprobados. Revisa tus comprobantes.`}
              </span>
              <button className="view-all-button" onClick={() => navigate('/estudiante/comprobantes')}>Ver solvencia</button>
            </div>

            <div className="stats-grid">
              <Card title="Mis pacientes" value={resumen?.pacientes ?? pacientes.length} icon="people" color="#16a34a" onClick={() => navigate('/estudiante/pacientes')} />
              <Card title="Mis citas" value={resumen?.citas ?? citas.length} icon="event" color="#0ea5e9" onClick={() => navigate('/estudiante/citas')} />
              <Card title="Mis prácticas" value={practicas.length} icon="science" color="#7c3aed" onClick={() => navigate('/estudiante/practicas')} />
              <Card title="Tratamientos activos" value={tratamientos.filter((t) => t.estado === 'activo').length} icon="medical_services" color="#f59e0b" onClick={() => irASeccion('clinica-tratamientos')} />
              <Card title="Pagos pendientes" value={pagosPendientes} icon="payments" color="#ef4444" onClick={() => navigate('/estudiante/pagos')} />
              <Card title="Hitos aprobados" value={`${hitosAprobados}/${totalHitos}`} icon="task_alt" color="#0284c7" onClick={() => navigate('/estudiante/comprobantes')} />
            </div>

            <div className="dashboard-row">
              <div className="dashboard-col full-width">
                <MiniBars titulo="Mis prácticas por estado" datos={practicasPorEstado} />
              </div>
            </div>

            <div className="dashboard-row">
              <div className="dashboard-col">
                <div className="dashboard-panel" id="clinica-citas">
                  <div className="panel-header">
                    <h2>Mis citas</h2>
                    <button className="view-all-button" onClick={() => navigate('/estudiante/citas')}>Ver todas</button>
                  </div>
                  {citas.length === 0 ? (
                    <div className="ext-empty">
                      <span className="material-icons">event_busy</span>
                      <h3>Sin citas</h3>
                      <p>Aún no tienes citas registradas.</p>
                    </div>
                  ) : (
                    <div className="practices-list">
                      {citas.map((cita) => (
                        <div key={cita.id} className="practice-item">
                          <div className="practice-icon">
                            <span className="material-icons">event</span>
                          </div>
                          <div className="practice-details">
                            <div className="practice-name">{cita.tratamiento}</div>
                            <div className="practice-info">
                              <span>{cita.paciente || 'Sin nombre registrado'}</span>
                              <span>{cita.doctor || 'Sin docente asignado'}</span>
                            </div>
                            <div className="practice-supervisor">{fechaHora(soloFecha(cita.fecha), cita.hora)} · {cita.estado}</div>
                          </div>
                          <button className="quick-action-btn small" onClick={() => setDetalle({ tipo: 'cita', dato: cita })}>
                            <span className="material-icons">visibility</span>
                            <span>Ver</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="dashboard-col">
                <div className="dashboard-panel" id="clinica-pacientes">
                  <div className="panel-header">
                    <h2>Mis pacientes</h2>
                    <button className="view-all-button" onClick={() => navigate('/estudiante/pacientes')}>Ver todos</button>
                  </div>
                  {pacientes.length === 0 ? (
                    <div className="ext-empty">
                      <span className="material-icons">people</span>
                      <h3>Sin pacientes</h3>
                      <p>Aún no tienes pacientes asignados.</p>
                    </div>
                  ) : (
                    <div className="supplies-list">
                      {pacientes.map((paciente) => (
                        <div key={paciente.id} className="supply-item">
                          <div className="supply-icon">
                            <span className="material-icons">person</span>
                          </div>
                          <div className="supply-details">
                            <div className="supply-name">{paciente.nombre}</div>
                            <div className="supply-info">
                              <span>{paciente.edad === null ? 'Edad sin registrar' : `${paciente.edad} años`}</span>
                              <span>{paciente.telefono || 'Sin teléfono'}</span>
                            </div>
                            <div className="supply-semester">Estado: {paciente.estado} · Registro: {formatearFecha(paciente.created_at)}</div>
                          </div>
                          <button className="quick-action-btn small" onClick={() => setDetalle({ tipo: 'paciente', dato: paciente })}>
                            <span className="material-icons">visibility</span>
                            <span>Ver</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="dashboard-row">
              <div className="dashboard-col">
                <div className="dashboard-panel" id="clinica-practicas">
                  <div className="panel-header">
                    <h2>Mis prácticas</h2>
                    <button className="view-all-button" onClick={() => navigate('/estudiante/practicas')}>Ver todas</button>
                  </div>
                  {practicas.length === 0 ? (
                    <div className="ext-empty">
                      <span className="material-icons">science</span>
                      <h3>Sin prácticas</h3>
                      <p>Aún no registraste prácticas clínicas.</p>
                    </div>
                  ) : (
                    <div className="practices-list">
                      {practicas.map((practica) => (
                        <div key={practica.id} className="practice-item">
                          <div className="practice-icon">
                            <span className="material-icons">science</span>
                          </div>
                          <div className="practice-details">
                            <div className="practice-name">{practica.nombre}</div>
                            <div className="practice-info">
                              <span>{practica.paciente}</span>
                              <span>{practica.supervisor || 'Sin supervisor'}</span>
                            </div>
                            <div className="practice-supervisor">
                              {practica.fecha} · {practica.estado}
                              {practica.calificacion !== null ? ` · Nota ${practica.calificacion}` : ''}
                            </div>
                          </div>
                          <button className="quick-action-btn small" onClick={() => setDetalle({ tipo: 'practica', dato: practica })}>
                            <span className="material-icons">visibility</span>
                            <span>Ver</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="dashboard-col">
                <div className="dashboard-panel" id="clinica-pagos">
                  <div className="panel-header">
                    <h2>Mis pagos</h2>
                    <button className="view-all-button" onClick={() => navigate('/estudiante/pagos')}>Ver todos</button>
                  </div>
                  {pagos.length === 0 ? (
                    <div className="ext-empty">
                      <span className="material-icons">payments</span>
                      <h3>Sin pagos</h3>
                      <p>No registras pagos de insumos.</p>
                    </div>
                  ) : (
                    <div className="supplies-list">
                      {pagos.map((pago) => (
                        <div key={pago.id} className="supply-item">
                          <div className="supply-icon"><span className="material-icons">receipt</span></div>
                          <div className="supply-details">
                            <div className="supply-name">{pago.procedimiento || 'Pago de insumos'}</div>
                            <div className="supply-info">
                              <span>{formatearMonto(pago.monto)}</span>
                              <span>{pago.fecha}</span>
                            </div>
                            <div className="supply-semester">Estado: {pago.estado}</div>
                          </div>
                          <button className="quick-action-btn small" onClick={() => setDetalle({ tipo: 'pago', dato: pago })}>
                            <span className="material-icons">visibility</span>
                            <span>Ver</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="dashboard-row">
              <div className="dashboard-col">
                <div className="dashboard-panel" id="clinica-tratamientos">
                  <div className="panel-header">
                    <h2>Mis tratamientos</h2>
                  </div>
                  {tratamientos.length === 0 ? (
                    <div className="ext-empty">
                      <span className="material-icons">medical_services</span>
                      <h3>Sin tratamientos</h3>
                      <p>No hay tratamientos registrados para tus pacientes.</p>
                    </div>
                  ) : (
                    <div className="courses-list">
                      {tratamientos.map((tratamiento) => {
                        const porcentaje = tratamiento.sesiones > 0
                          ? Math.round((tratamiento.sesiones_realizadas / tratamiento.sesiones) * 100)
                          : 0;
                        return (
                          <div key={tratamiento.id} className="course-item">
                            <div className="course-header">
                              <div className="course-name">{tratamiento.diagnostico}</div>
                              <div className="course-instructor">{tratamiento.paciente || 'Sin nombre registrado'} · {tratamiento.estado}</div>
                            </div>
                            <div className="course-progress-container">
                              <div className="course-progress-bar">
                                <div className="course-progress-fill" style={{ width: `${porcentaje}%` }} />
                              </div>
                              <div className="course-progress-text">{tratamiento.sesiones_realizadas}/{tratamiento.sesiones} sesiones</div>
                            </div>
                            <button className="quick-action-btn small" onClick={() => setDetalle({ tipo: 'tratamiento', dato: tratamiento })}>
                              <span className="material-icons">visibility</span>
                              <span>Ver</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="dashboard-col">
                <div className="dashboard-panel" id="clinica-historial">
                  <div className="panel-header">
                    <h2>Historial de mis pacientes</h2>
                  </div>
                  {historial.length === 0 ? (
                    <div className="ext-empty">
                      <span className="material-icons">history</span>
                      <h3>Sin historial</h3>
                      <p>No hay registros clínicos para tus pacientes.</p>
                    </div>
                  ) : (
                    <div className="practices-list">
                      {historial.map((registro) => (
                        <div key={registro.id} className="practice-item">
                          <div className="practice-icon">
                            <span className="material-icons">description</span>
                          </div>
                          <div className="practice-details">
                            <div className="practice-name">{registro.tratamiento}</div>
                            <div className="practice-info">
                              <span>{registro.paciente || 'Sin nombre registrado'}</span>
                              <span>{registro.doctor || 'Sin docente registrado'}</span>
                            </div>
                            <div className="practice-supervisor">{formatearFecha(registro.fecha)} · {registro.diagnostico}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="dashboard-row">
              <div className="dashboard-col wide-col">
                <div className="dashboard-panel">
                  <div className="panel-header">
                    <h2>Acciones rápidas</h2>
                  </div>
                  <div className="quick-actions">
                    <button className="quick-action-btn" onClick={() => navigate('/estudiante/citas')}>
                      <span className="material-icons">event</span>
                      <span>Mis citas</span>
                    </button>
                    <button className="quick-action-btn" onClick={() => navigate('/estudiante/pacientes')}>
                      <span className="material-icons">people</span>
                      <span>Mis pacientes</span>
                    </button>
                    <button className="quick-action-btn" onClick={() => navigate('/estudiante/practicas')}>
                      <span className="material-icons">science</span>
                      <span>Mis prácticas</span>
                    </button>
                    <button className="quick-action-btn" onClick={() => navigate('/estudiante/insumos')}>
                      <span className="material-icons">inventory_2</span>
                      <span>Solicitar insumos</span>
                    </button>
                    <button className="quick-action-btn" onClick={() => navigate('/estudiante/comprobantes')}>
                      <span className="material-icons">receipt_long</span>
                      <span>Solvencia</span>
                    </button>
                    <button className="quick-action-btn" onClick={() => navigate('/estudiante/cursos')}>
                      <span className="material-icons">book</span>
                      <span>Mis cursos</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {detalle && (
          <div className="modal-overlay">
            <div className="modal-content">
              <div className="modal-header">
                <h2>
                  {detalle.tipo === 'cita' ? 'Detalle de la cita'
                    : detalle.tipo === 'paciente' ? 'Detalle del paciente'
                      : detalle.tipo === 'practica' ? 'Detalle de la práctica'
                        : detalle.tipo === 'pago' ? 'Detalle del pago'
                          : 'Detalle del tratamiento'}
                </h2>
                <button className="close-button" onClick={() => setDetalle(null)}>
                  <span className="material-icons">close</span>
                </button>
              </div>
              <div className="modal-body">{renderDetalle()}</div>
              <div className="modal-footer">
                <button className="secondary-button" onClick={() => setDetalle(null)}>Cerrar</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default EstudianteDashboard;
