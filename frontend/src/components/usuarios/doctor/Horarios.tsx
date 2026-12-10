import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../DashboardLayout';
import { clinicaApi } from '../../../services/clinicaApi';
import type { Cita } from '../../../services/clinicaApi';
import { useCurrentUser, useCurrentUserName } from '../../../hooks/useCurrentUser';
import '../RoleExtra.css';

interface Bloque {
  id: number;
  hora: string;
  etiqueta: string;
  paciente: string;
  estado: 'ocupado';
  cita: Cita;
}

interface Dia {
  nombre: string;
  bloques: Bloque[];
}

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const DoctorHorarios: React.FC = () => {
  const navigate = useNavigate();
  const userName = useCurrentUserName('Docente');
  const user = useCurrentUser();
  const [citas, setCitas] = useState<Cita[]>([]);
  const [estudiantes, setEstudiantes] = useState<number>(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<Cita | null>(null);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      try {
        const [citasApi, estudiantesApi] = await Promise.all([
          clinicaApi.citas(),
          clinicaApi.estudiantes(),
        ]);
        if (!activo) return;
        setCitas(user?.id != null ? citasApi.filter(cita => cita.doctor_id === user.id) : citasApi);
        setEstudiantes(estudiantesApi.length);
      } catch {
        if (activo) setError('No fue posible cargar las citas reales.');
      } finally {
        if (activo) setCargando(false);
      }
    };
    cargar();
    return () => {
      activo = false;
    };
  }, [user?.id]);

  const dias: Dia[] = DIAS.map((nombre, indice) => ({
    nombre,
    bloques: citas
      .filter(cita => {
        const fecha = new Date(`${cita.fecha.slice(0, 10)}T00:00:00`);
        return !Number.isNaN(fecha.getTime()) && (fecha.getDay() + 6) % 7 === indice;
      })
      .map(cita => ({
        id: cita.id,
        hora: cita.hora.slice(0, 5),
        etiqueta: cita.tratamiento,
        paciente: cita.paciente ?? `Paciente #${cita.paciente_id}`,
        estado: 'ocupado' as const,
        cita,
      }))
      .sort((a, b) => a.hora.localeCompare(b.hora)),
  }));

  const pendientes = citas.filter(cita => cita.estado === 'pendiente').length;
  const completadas = citas.filter(cita => cita.estado === 'completada').length;
  const indiceHoy = (new Date().getDay() + 6) % 7;

  return (
    <DashboardLayout userType="doctor" userName={userName}>
      <div className="ext-page">
        <div className="ext-header">
          <div>
            <h1>Horarios y Disponibilidad</h1>
            <p className="ext-sub">Consulta las citas reales registradas por día y coordina tu agenda.</p>
          </div>
          <div className="ext-actions">
            <button className="add-button" onClick={() => navigate('/doctor/citas')}>
              <span className="material-icons">add_circle</span>
              Agendar cita
            </button>
          </div>
        </div>

        {error && <div className="empty-state">{error}</div>}

        <div className="ext-stats">
          <div className="ext-stat" style={{ '--stat-color': '#0284c7' } as React.CSSProperties}>
            <span className="ext-stat-icon"><span className="material-icons">event_busy</span></span>
            <div><strong>{citas.length}</strong><span>Citas registradas</span></div>
          </div>
          <div className="ext-stat" style={{ '--stat-color': '#f59e0b' } as React.CSSProperties}>
            <span className="ext-stat-icon"><span className="material-icons">hourglass_top</span></span>
            <div><strong>{pendientes}</strong><span>Citas pendientes</span></div>
          </div>
          <div className="ext-stat" style={{ '--stat-color': '#16a34a' } as React.CSSProperties}>
            <span className="ext-stat-icon"><span className="material-icons">event_available</span></span>
            <div><strong>{completadas}</strong><span>Citas completadas</span></div>
          </div>
          <div className="ext-stat" style={{ '--stat-color': '#7c3aed' } as React.CSSProperties}>
            <span className="ext-stat-icon"><span className="material-icons">school</span></span>
            <div><strong>{estudiantes}</strong><span>Estudiantes registrados</span></div>
          </div>
        </div>

        <div className="ext-card">
          <div className="ext-card-head">
            <div>
              <h2>Agenda de citas</h2>
              <p>Cada bloque corresponde a una cita real registrada en el sistema.</p>
            </div>
            <div className="ext-actions">
              <span className="ext-pill confirmada">Citas</span>
              <span className="ext-pill activo">Por día</span>
            </div>
          </div>
          <div className="ext-card-body">
            {cargando && <div className="empty-state">Cargando datos reales...</div>}
            {!cargando && citas.length === 0 && (
              <div className="empty-state">No hay registros reales registrados</div>
            )}
            <div className="ext-week">
              {dias.map((dia, index) => (
                <div key={dia.nombre} className={`ext-day ${index === indiceHoy ? 'hoy' : ''}`}>
                  <h3>{dia.nombre}</h3>
                  <ul>
                    {dia.bloques.map(bloque => (
                      <li
                        key={bloque.id}
                        className={bloque.estado}
                        role="button"
                        tabIndex={0}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setDetalle(bloque.cita)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setDetalle(bloque.cita);
                          }
                        }}
                      >
                        <strong>{bloque.hora}</strong>
                        {bloque.etiqueta}
                        <small>{bloque.paciente}</small>
                        <small className="ext-sub">Ver detalle</small>
                      </li>
                    ))}
                    {dia.bloques.length === 0 && (
                      <li className="ext-empty">Sin citas registradas</li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>

        {detalle && (
          <div className="modal-overlay" onClick={() => setDetalle(null)}>
            <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="horario-cita-detalle-titulo" onClick={(event) => event.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h2 id="horario-cita-detalle-titulo">Detalle de la cita</h2>
                  <p className="ext-sub" style={{ marginTop: '0.2rem' }}>
                    {new Date(detalle.fecha).toLocaleDateString('es-ES')} · {detalle.hora.slice(0, 5)}
                  </p>
                </div>
                <button className="close-button" onClick={() => setDetalle(null)} aria-label="Cerrar detalle">
                  <span className="material-icons">close</span>
                </button>
              </div>
              <div className="modal-body">
                <div className="form-group">
                  <label>Paciente</label>
                  <strong>{detalle.paciente || `Paciente #${detalle.paciente_id}`}</strong>
                </div>
                <div className="form-group">
                  <label>Tratamiento</label>
                  <strong>{detalle.tratamiento}</strong>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Fecha</label>
                    <strong>{new Date(detalle.fecha).toLocaleDateString('es-ES')}</strong>
                  </div>
                  <div className="form-group">
                    <label>Hora</label>
                    <strong>{detalle.hora.slice(0, 5)}</strong>
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Estado</label>
                    <span className={`status-badge ${detalle.estado}`}>{detalle.estado}</span>
                  </div>
                  <div className="form-group">
                    <label>Teléfono</label>
                    <strong>{detalle.telefono || 'Sin teléfono registrado'}</strong>
                  </div>
                </div>
                <div className="form-group">
                  <label>Doctor</label>
                  <strong>{detalle.doctor || 'Sin doctor registrado'}</strong>
                </div>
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

export default DoctorHorarios;