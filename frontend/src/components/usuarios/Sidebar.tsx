import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { actualizarUser, clearStoredUser, getStoredUser } from '../../services/authApi';
import type { PerfilUserPayload, UIRole } from '../../services/authApi';
import { roleMeta } from './roleConfig';
import './Sidebar.css';

type ProfileTab = 'perfil' | 'config';
type ProfileFeedback = { tipo: 'ok' | 'error'; texto: string };
const EMPTY_FORM = { nombre: '', apellido: '', email: '', telefono: '', password: '' };

type UserType = UIRole;

interface SidebarProps {
  userType: UserType;
  userName: string;
  userImage?: string;
  isOpen: boolean;
  onClose: () => void;
}

type BadgeTone = 'primary' | 'danger' | 'warning' | 'neutral';

interface MenuOption {
  path: string;
  icon: string;
  label: string;
  badge?: number;
  badgeTone?: BadgeTone;
}

interface MenuGroup {
  title: string;
  items: MenuOption[];
}

const getMenuGroups = (userType: UserType): MenuGroup[] => {
  switch (userType) {
    case 'administrador':
      return [
        {
          title: 'Principal',
          items: [{ path: '/admin/dashboard', icon: 'dashboard', label: 'Dashboard' }],
        },
        {
          title: 'Gestión de personas',
          items: [
            { path: '/admin/usuarios', icon: 'people', label: 'Usuarios' },
            { path: '/admin/pacientes', icon: 'groups', label: 'Pacientes' },
            { path: '/admin/doctores', icon: 'medical_services', label: 'Doctores' },
            { path: '/admin/estudiantes', icon: 'school', label: 'Estudiantes' },
          ],
        },
            {
              title: 'Operación de la clínica',
              items: [
                { path: '/admin/citas', icon: 'event', label: 'Citas' },
                { path: '/admin/pagos', icon: 'payments', label: 'Pagos' },
                { path: '/admin/inventario', icon: 'inventory', label: 'Inventario' },
                { path: '/admin/reportes', icon: 'assessment', label: 'Reportes' },
                { path: '/admin/comprobantes', icon: 'receipt_long', label: 'Comprobantes' },
                { path: '/admin/actividad', icon: 'history', label: 'Actividad' },
              ],
            },
        {
          title: 'Sistema',
          items: [{ path: '/admin/configuracion', icon: 'settings', label: 'Configuración' }],
        },
      ];
    case 'recepcionista':
      return [
        {
          title: 'Principal',
          items: [{ path: '/recepcionista/dashboard', icon: 'dashboard', label: 'Dashboard' }],
        },
            {
              title: 'Recepción',
              items: [
                { path: '/recepcionista/citas', icon: 'event', label: 'Agenda de Citas' },
                { path: '/recepcionista/pacientes', icon: 'groups', label: 'Pacientes' },
                { path: '/recepcionista/pagos', icon: 'payments', label: 'Pagos y Cobros' },
              ],
            },
      ];
    case 'doctor':
      return [
        {
          title: 'Principal',
          items: [{ path: '/doctor/dashboard', icon: 'dashboard', label: 'Dashboard' }],
        },
            {
              title: 'Atención clínica',
              items: [
                { path: '/doctor/pacientes', icon: 'people', label: 'Pacientes' },
                { path: '/doctor/citas', icon: 'event', label: 'Citas' },
                { path: '/doctor/tratamientos', icon: 'healing', label: 'Tratamientos' },
                { path: '/doctor/historial', icon: 'history', label: 'Historial Clínico' },
              ],
            },
        {
          title: 'Docencia',
          items: [
            { path: '/doctor/estudiantes', icon: 'school', label: 'Estudiantes' },
            { path: '/doctor/hoja-control', icon: 'inventory_2', label: 'Hoja de Control' },
            { path: '/doctor/cursos', icon: 'book', label: 'Cursos y módulos' },
            { path: '/doctor/horarios', icon: 'schedule', label: 'Horarios' },
          ],
        },
      ];
    case 'estudiante':
      return [
        {
          title: 'Principal',
          items: [{ path: '/estudiante/dashboard', icon: 'dashboard', label: 'Dashboard' }],
        },
            {
              title: 'Práctica clínica',
              items: [
                { path: '/estudiante/pacientes', icon: 'people', label: 'Pacientes' },
                { path: '/estudiante/citas', icon: 'event', label: 'Citas' },
                { path: '/estudiante/practicas', icon: 'science', label: 'Prácticas' },
                { path: '/estudiante/insumos', icon: 'inventory_2', label: 'Insumos' },
              ],
            },
        {
          title: 'Académico',
          items: [
            { path: '/estudiante/cursos', icon: 'book', label: 'Cursos' },
            { path: '/estudiante/pagos', icon: 'payments', label: 'Mis Pagos' },
            { path: '/estudiante/comprobantes', icon: 'receipt_long', label: 'Solvencia' },
          ],
        },
      ];
    case 'inventario':
      return [
        {
          title: 'Principal',
          items: [{ path: '/inventario/dashboard', icon: 'dashboard', label: 'Dashboard' }],
        },
            {
              title: 'Existencias',
              items: [
                { path: '/inventario/productos', icon: 'inventory_2', label: 'Productos' },
                { path: '/inventario/movimientos', icon: 'swap_vert', label: 'Movimientos' },
                { path: '/inventario/alertas', icon: 'notifications', label: 'Alertas' },
                { path: '/inventario/caducidades', icon: 'event_available', label: 'Caducidades' },
                { path: '/inventario/prediccion', icon: 'query_stats', label: 'Predicción' },
              ],
            },
            {
              title: 'Abastecimiento',
              items: [
                { path: '/inventario/proveedores', icon: 'local_shipping', label: 'Proveedores' },
                { path: '/inventario/pedidos', icon: 'shopping_cart', label: 'Pedidos' },
              ],
            },
        {
          title: 'Análisis',
          items: [
            { path: '/inventario/reportes', icon: 'assessment', label: 'Reportes' },
            { path: '/inventario/analitica', icon: 'insights', label: 'Analítica' },
          ],
        },
      ];
    case 'proveedor':
      return [
        {
          title: 'Principal',
          items: [{ path: '/proveedor/dashboard', icon: 'dashboard', label: 'Dashboard' }],
        },
      ];
    default:
      return [];
  }
};

const Sidebar: React.FC<SidebarProps> = ({
  userType,
  userName,
  userImage,
  isOpen = false,
  onClose,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const meta = roleMeta[userType];
  const groups = getMenuGroups(userType);

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  const [profileOpen, setProfileOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<ProfileTab>('perfil');
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<ProfileFeedback | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const storedUser = getStoredUser();

  const abrirEdicion = () => {
    if (storedUser) {
      setForm({
        nombre: storedUser.nombre || '',
        apellido: storedUser.apellido || '',
        email: storedUser.email || '',
        telefono: storedUser.telefono || '',
        password: '',
      });
    }
    setFeedback(null);
    setProfileOpen(false);
    setEditOpen(true);
  };

  const onFormChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const guardarPerfil = async () => {
    if (!storedUser) return;
    if (!form.nombre.trim() || !form.email.trim()) {
      setFeedback({ tipo: 'error', texto: 'Nombre y correo son obligatorios.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const payload: PerfilUserPayload = {
        nombre: form.nombre.trim(),
        apellido: form.apellido.trim(),
        email: form.email.trim(),
        telefono: form.telefono.trim(),
      };
      if (form.password.trim()) payload.password = form.password;
      const actualizado = await actualizarUser(storedUser.id, payload);
      localStorage.setItem('odontopro_user', JSON.stringify({ ...storedUser, ...actualizado }));
      setFeedback({ tipo: 'ok', texto: 'Perfil actualizado correctamente.' });
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      setFeedback({
        tipo: 'error',
        texto: error instanceof Error ? error.message : 'No se pudo actualizar el perfil.',
      });
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    onClose();
  }, [location.pathname, onClose]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <>
      <aside
        className={`sidebar${isOpen ? ' is-open' : ''}`}
        style={{ '--user-color': meta.color } as React.CSSProperties}
        aria-label="Navegación principal"
      >
        <div className="sidebar-brand">
          <img src="/logoclinica.jpg" alt="Logo Clínica Unifranz" />
          <div className="sidebar-brand-text">
            <span className="sidebar-brand-name">Clínica Unifranz</span>
            <span className="sidebar-brand-sub">OdontoPro · Gestión Clínica</span>
          </div>
          <button
            type="button"
            className="sidebar-close"
            onClick={onClose}
            aria-label="Cerrar menú de navegación"
          >
            <span className="material-icons">close</span>
          </button>
        </div>

        <nav className="sidebar-nav">
          {groups.map((group) => (
            <div key={group.title} className="sidebar-group">
              <p className="sidebar-nav-title">{group.title}</p>
              <ul>
                {group.items.map((option) => {
                  const active = isActive(option.path);
                  const tone: BadgeTone = option.badgeTone ?? 'primary';
                  return (
                    <li key={option.path} className={active ? 'active' : ''}>
                      <Link
                        to={option.path}
                        title={option.label}
                        aria-current={active ? 'page' : undefined}
                      >
                        <span className="menu-icon">
                          <span className="material-icons">{option.icon}</span>
                        </span>
                        <span className="menu-label">{option.label}</span>
                        {option.badge ? (
                          <span className={`menu-badge ${tone}`}>
                            {option.badge > 99 ? '99+' : option.badge}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-profile-area">
            {profileOpen && (
              <div className="profile-popover" role="dialog" aria-label="Perfil de usuario">
                <div className="profile-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={profileTab === 'perfil'}
                    className={`profile-tab${profileTab === 'perfil' ? ' active' : ''}`}
                    onClick={() => setProfileTab('perfil')}
                  >
                    <span className="material-icons">person</span>Perfil
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={profileTab === 'config'}
                    className={`profile-tab${profileTab === 'config' ? ' active' : ''}`}
                    onClick={() => setProfileTab('config')}
                  >
                    <span className="material-icons">settings</span>Configuración
                  </button>
                </div>

                {profileTab === 'perfil' ? (
                  <div className="profile-tab-body">
                    <div className="profile-line">
                      <span className="material-icons">mail</span>
                      <span title={storedUser?.email || undefined}>{storedUser?.email || 'Sin correo'}</span>
                    </div>
                    <div className="profile-line">
                      <span className="material-icons">{meta.icon}</span>
                      <span>{meta.label}</span>
                    </div>
                    <button type="button" className="profile-action" onClick={abrirEdicion}>
                      <span className="material-icons">edit</span>Editar perfil
                    </button>
                  </div>
                ) : (
                  <div className="profile-tab-body">
                    {userType === 'administrador' ? (
                      <button
                        type="button"
                        className="profile-action"
                        onClick={() => {
                          setProfileOpen(false);
                          navigate('/admin/configuracion');
                        }}
                      >
                        <span className="material-icons">settings</span>Configuración del sistema
                      </button>
                    ) : (
                      <p className="profile-hint">
                        La configuración general la gestiona el administrador de OdontoPro.
                      </p>
                    )}
                    <button
                      type="button"
                      className="profile-action danger"
                      onClick={() => {
                        clearStoredUser();
                        navigate('/login', { replace: true });
                      }}
                    >
                      <span className="material-icons">logout</span>Cerrar sesión
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              className={`user-profile${profileOpen ? ' is-open' : ''}`}
              onClick={() => setProfileOpen((open) => !open)}
              aria-expanded={profileOpen}
              aria-haspopup="dialog"
            >
              <div className="user-image">
                {userImage ? (
                  <img src={userImage} alt={userName} />
                ) : (
                  <div className="user-avatar">{userName.charAt(0).toUpperCase()}</div>
                )}
              </div>
              <div className="user-info">
                <h3 title={userName}>{userName}</h3>
                <p className="user-role" title={meta.label}>
                  <span className="material-icons">{meta.icon}</span>
                  <span className="user-role-label">{meta.label}</span>
                </p>
              </div>
              <span className="profile-chevron" aria-hidden="true">
                <span className="material-icons">expand_less</span>
              </span>
            </button>
          </div>
        </div>
      </aside>

      {editOpen && storedUser && (
        <div className="profile-modal-overlay" onClick={() => setEditOpen(false)}>
          <div
            className="profile-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Editar perfil"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="profile-modal-header">
              <h3>Editar perfil</h3>
              <button type="button" className="profile-modal-close" onClick={() => setEditOpen(false)} aria-label="Cerrar">
                <span className="material-icons">close</span>
              </button>
            </div>
            <div className="profile-modal-body">
              {feedback && <div className={`profile-feedback ${feedback.tipo}`}>{feedback.texto}</div>}
              <div className="profile-form-row">
                <label>Nombre
                  <input name="nombre" value={form.nombre} onChange={onFormChange} />
                </label>
                <label>Apellido
                  <input name="apellido" value={form.apellido} onChange={onFormChange} />
                </label>
              </div>
              <label>Correo electrónico
                <input name="email" type="email" value={form.email} onChange={onFormChange} />
              </label>
              <label>Teléfono
                <input name="telefono" value={form.telefono} onChange={onFormChange} />
              </label>
              <label>Nueva contraseña (opcional)
                <input name="password" type="password" value={form.password} onChange={onFormChange} placeholder="Déjalo vacío para no cambiarla" />
              </label>
            </div>
            <div className="profile-modal-footer">
              <button type="button" className="profile-btn ghost" onClick={() => setEditOpen(false)}>Cancelar</button>
              <button type="button" className="profile-btn primary" onClick={() => void guardarPerfil()} disabled={saving}>
                {saving ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        className={`sidebar-overlay${isOpen ? ' is-visible' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
    </>
  );
};

export default Sidebar;
