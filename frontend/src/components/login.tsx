import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import UserRedirect from './usuarios/UserRedirect';
import { login, displayName, type AuthUser } from '../services/authApi';
import './login.css';

const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [authenticatedUser, setAuthenticatedUser] = useState<AuthUser | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const state = location.state as { userEmail: string; userPassword: string } | null;
    if (state?.userEmail) {
      setEmail(state.userEmail);
      setPassword(state.userPassword || '123456');
    }
  }, [location]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Por favor, complete todos los campos');
      return;
    }

    setLoading(true);
    try {
      const user = await login({ email, password });
      localStorage.setItem('odontopro_user', JSON.stringify(user));
      setAuthenticatedUser(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión. Inténtelo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const detectCapsLock = (event: React.KeyboardEvent) => {
    setCapsLock(event.getModifierState?.('CapsLock') ?? false);
  };

  if (authenticatedUser) {
    return (
      <UserRedirect
        userType={authenticatedUser.rol}
        userName={displayName(authenticatedUser)}
      />
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-brand-panel">
        <span className="auth-orb auth-orb-1" aria-hidden="true" />
        <span className="auth-orb auth-orb-2" aria-hidden="true" />
        <span className="auth-orb auth-orb-3" aria-hidden="true" />
        <div className="auth-brand-inner">
          <div className="auth-logo">
            <img src="/logoclinica.jpg" alt="Logo Clínica Odontológica Unifranz" />
            <div>
              <h2>Clínica Odontológica Unifranz</h2>
              <p>Sistema de gestión odontológica <strong>OdontoPro</strong></p>
            </div>
          </div>
          <div className="auth-brand-quote">
            <h3>Tu salud bucal, en buenas manos</h3>
            <p>Accede al panel de administración, agenda tus citas, gestiona inventario y mucho más desde un solo lugar.</p>
          </div>
          <ul className="auth-benefits">
            <li><span className="material-icons">check_circle</span> Gestión de citas y pacientes</li>
            <li><span className="material-icons">check_circle</span> Control de inventario y proveedores</li>
            <li><span className="material-icons">check_circle</span> Historial clínico y reportes</li>
            <li><span className="material-icons">check_circle</span> Acceso por rol especializado</li>
          </ul>
        </div>
      </div>

      <div className="auth-card-panel">
        <div className="auth-card">
          <div className="auth-card-header">
            <span className="auth-eyebrow">Bienvenido de nuevo</span>
            <h1>Iniciar Sesión</h1>
            <p>Ingresa tus credenciales registradas para acceder al portal.</p>
          </div>

          {error && (
            <div className="auth-alert" role="alert">
              <span className="material-icons">error_outline</span>
              {error}
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="form-group auth-field">
              <label htmlFor="email">Correo Electrónico</label>
              <div className="input-control">
                <span className="material-icons field-icon">mail_outline</span>
                <input
                  type="email"
                  id="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@odontopro.local"
                  autoComplete="username"
                  required
                />
              </div>
            </div>

            <div className="form-group auth-field">
              <label htmlFor="password">Contraseña</label>
              <div className={`input-control${capsLock ? ' caps-on' : ''}`}>
                <span className="material-icons field-icon">lock_outline</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={detectCapsLock}
                  onKeyDown={detectCapsLock}
                  placeholder="Ingrese su contraseña"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={showPassword}
                >
                  <span className="material-icons">{showPassword ? 'visibility_off' : 'visibility'}</span>
                </button>
              </div>
              {capsLock && (
                <span className="auth-hint">
                  <span className="material-icons">keyboard_capslock</span>
                  Las mayúsculas están activadas
                </span>
              )}
            </div>

            <button type="submit" className="auth-submit" disabled={loading}>
              {loading ? <><span className="spinner" /> Procesando...</> : <><span>Ingresar al Portal</span><span className="material-icons">arrow_forward</span></>}
            </button>
          </form>

          <div className="auth-links">
            <button type="button" className="auth-link-button" onClick={() => navigate('/')}>
              <span className="material-icons">arrow_back</span> Volver al inicio
            </button>
            <button type="button" className="auth-link-button" onClick={() => navigate('/register')}>
              No tiene cuenta · Regístrese
            </button>
          </div>

          <p className="auth-support">
            <span className="material-icons">support_agent</span>
            ¿Problemas para ingresar? Contacta a secretaría de la clínica.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
