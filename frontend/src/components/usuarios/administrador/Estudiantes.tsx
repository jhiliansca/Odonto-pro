import React, { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '../DashboardLayout';
import Card from '../Card';
import './Estudiantes.css';
import { displayName, fetchUsers, type AuthUser } from '../../../services/authApi';
import { useCurrentUserName } from '../../../hooks/useCurrentUser';

function ini(nombre: string) { return nombre.trim().charAt(0).toUpperCase() || ''; }

const Estudiantes: React.FC = () => {
  const userName = useCurrentUserName();
  const [estudiantes, setEstudiantes] = useState<AuthUser[]>([]);
  const [cargando, setCargando] = useState(true);
  const [activeTab, setActiveTab] = useState('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [sel, setSel] = useState<AuthUser | null>(null);

  useEffect(() => { let a=true; fetchUsers().then(u=>{if(a) setEstudiantes(u.filter(x=>x.rol==='estudiante'));}).catch(()=>{if(a) setEstudiantes([]);}).finally(()=>{if(a) setCargando(false);}); return ()=>{a=false}; }, []);

  const semestres = useMemo(() => Array.from(new Set(estudiantes.map(e => e.semestre || '').filter(Boolean))), [estudiantes]);
  const filtered = estudiantes.filter(e => {
    const matchTab = activeTab==='todos' || (activeTab==='activos'&&e.estado==='activo') || (activeTab==='inactivos'&&e.estado==='inactivo') || activeTab===e.semestre;
    const term = searchTerm.toLowerCase();
    return matchTab && (!term || displayName(e).toLowerCase().includes(term) || (e.email||'').toLowerCase().includes(term) || (e.carrera||'').toLowerCase().includes(term) || (e.tipoSemestre||'').toLowerCase().includes(term));
  });
  const stats = { total: estudiantes.length, activos: estudiantes.filter(e=>e.estado==='activo').length, inactivos: estudiantes.filter(e=>e.estado==='inactivo').length, semestres: semestres.length };

  return (
    <DashboardLayout userType="administrador" userName={userName}>
      <div className="estudiantes-container">
        <div className="page-header"><h1>Gestión de Estudiantes</h1><div className="page-header-note"><span className="material-icons">badge</span>Perfil académico · se edita desde Usuarios</div></div>
        <div className="stats-grid">
          <Card title="Total Estudiantes" value={stats.total} icon="school" color="#f59e0b" />
          <Card title="Activos" value={stats.activos} icon="check_circle" color="#16a34a" />
          <Card title="Inactivos" value={stats.inactivos} icon="block" color="#dc2626" />
          <Card title="Semestres" value={stats.semestres} icon="category" color="#8b5cf6" />
        </div>
        <div className="filter-container">
          <div className="tabs">
            {['todos','activos','inactivos',...semestres].map(t => <button key={t} className={`tab ${activeTab===t?'active':''}`} onClick={()=>setActiveTab(t)}>{t==='todos'?'Todos':t==='activos'?'Activos':t==='inactivos'?'Inactivos':`Semestre ${t}`}</button>)}
          </div>
          <div className="search-box"><span className="material-icons">search</span><input placeholder="Buscar estudiante, carrera, tipo semestre..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} /></div>
        </div>

        <div className="estudiantes-grid">
          {filtered.length ? filtered.map(e => {
            const abierto = sel?.id === e.id;
            return (
              <div
                key={e.id}
                className={`estudiante-card perfil-card ${abierto ? 'selected' : ''}`}
                style={{ '--role-accent': '#d99a3a' } as React.CSSProperties}
                onClick={() => setSel(abierto ? null : e)}
                role="button"
                tabIndex={0}
                aria-expanded={abierto}
                onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSel(abierto ? null : e); } }}
              >
                <div className="perfil-card-top">
                  <div className={`estudiante-avatar ${e.estado}`}>{ini(displayName(e))}</div>
                  <div className="estudiante-info">
                    <h3>{displayName(e)}</h3>
                    <p className="estudiante-semestre">Semestre {e.semestre || '—'} {e.tipoSemestre ? `· ${e.tipoSemestre}` : ''}</p>
                    <div className="usuario-meta">
                      <span className={`status-badge ${e.estado}`}>{e.estado}</span>
                      {e.carrera && <span className="rol-badge estudiante">{e.carrera}</span>}
                    </div>
                  </div>
                  <span className={`perfil-chevron ${abierto ? 'open' : ''}`} aria-hidden="true">
                    <span className="material-icons">expand_more</span>
                  </span>
                </div>
                <div className="perfil-details-grid">
                  <div className="perfil-detail"><span className="material-icons">mail</span><div><small>Email</small><span>{e.email}</span></div></div>
                  <div className="perfil-detail"><span className="material-icons">call</span><div><small>Teléfono</small><span>{e.telefono || 'Sin registrar'}</span></div></div>
                  <div className="perfil-detail"><span className="material-icons">badge</span><div><small>CI</small><span>{e.ci || 'Sin registrar'}</span></div></div>
                  <div className="perfil-detail"><span className="material-icons">groups</span><div><small>Grupo</small><span>{e.grupo || 'Sin registrar'}</span></div></div>
                  <div className="perfil-detail"><span className="material-icons">wb_sunny</span><div><small>Turno</small><span>{e.turno || 'Sin registrar'}</span></div></div>
                  <div className="perfil-detail"><span className="material-icons">event</span><div><small>Registro</small><span>{e.fechaRegistro}</span></div></div>
                </div>
                {abierto && (
                  <div className="perfil-extra">
                    <div className="perfil-extra-block">
                      <span className="perfil-extra-label"><span className="material-icons">school</span>Información académica</span>
                      <p>Carrera: {e.carrera || 'Sin registrar'} · Tipo: {e.tipoSemestre || 'Sin registrar'} · Semestre: {e.semestre || '—'}</p>
                    </div>
                    <div className="perfil-extra-cols">
                      <div className="perfil-extra-block">
                        <span className="perfil-extra-label"><span className="material-icons">location_on</span>Dirección</span>
                        <p>{e.direccion || 'Sin registrar'}</p>
                      </div>
                      <div className="perfil-extra-block">
                        <span className="perfil-extra-label"><span className="material-icons">sticky_note_2</span>Observaciones</span>
                        <p>{e.observaciones || 'Sin observaciones'}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          }) : <div className="no-results"><span className="material-icons">search_off</span><p>{cargando?'Cargando estudiantes...':'No hay estudiantes registrados con estos filtros.'}</p></div>}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Estudiantes;
