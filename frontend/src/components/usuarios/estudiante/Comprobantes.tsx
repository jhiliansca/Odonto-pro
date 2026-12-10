import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, CSSProperties, FormEvent } from 'react';
import DashboardLayout from '../DashboardLayout';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import { solvenciaApi } from '../../../services/solvenciaApi';
import type { Comprobante, EstadoComprobante, Hito, SolvenciaEstado } from '../../../services/solvenciaApi';
import { catalogoApi } from '../../../services/catalogoApi';
import type { Semestre } from '../../../services/catalogoApi';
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

interface FormularioComprobante {
  hitoId: string;
  alcance: 'hito' | 'semestre';
  monto: string;
  imagen: string;
  observaciones: string;
}

const formularioVacio: FormularioComprobante = {
  hitoId: '',
  alcance: 'hito',
  monto: '',
  imagen: '',
  observaciones: '',
};

function mensajeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado al consultar la solvencia.';
}

function formatearMonto(valor: number): string {
  const numero = Number(valor);
  return `Bs ${formatoNumero.format(Number.isFinite(numero) ? numero : 0)}`;
}

const EstudianteComprobantes = () => {
  const user = useCurrentUser();
  const estudianteId = user?.id ?? 0;

  const [semestres, setSemestres] = useState<Semestre[]>([]);
  const [hitos, setHitos] = useState<Hito[]>([]);
  const [comprobantes, setComprobantes] = useState<Comprobante[]>([]);
  const [estado, setEstado] = useState<SolvenciaEstado | null>(null);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');
  const [notificacion, setNotificacion] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<FormularioComprobante>(formularioVacio);
  const [formError, setFormError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [verImagen, setVerImagen] = useState<Comprobante | null>(null);

  const semestreId = useMemo(() => {
    const numero = Number(String(user?.semestre ?? '').replace(/\D/g, ''));
    if (!numero) return null;
    return semestres.find((s) => s.numero === numero)?.id ?? null;
  }, [semestres, user?.semestre]);

  const cargarDatos = useCallback(async () => {
    if (!estudianteId) {
      setCargando(false);
      return;
    }
    setActualizando(true);
    setError('');
    try {
      const semestresData = await catalogoApi.semestres();
      setSemestres(semestresData);
      const numero = Number(String(user?.semestre ?? '').replace(/\D/g, ''));
      const semestreActual = semestresData.find((s) => s.numero === numero)?.id ?? null;
      if (!semestreActual) {
        setHitos([]);
        setComprobantes([]);
        setEstado(null);
        setError('No se encontró tu semestre académico. Contacta a la coordinación.');
        return;
      }
      const [hitosData, comprobantesData, estadoData] = await Promise.all([
        solvenciaApi.hitos(semestreActual),
        solvenciaApi.comprobantes({ estudianteId, semestreId: semestreActual }),
        solvenciaApi.estado(estudianteId, semestreActual),
      ]);
      setHitos(hitosData);
      setComprobantes(comprobantesData);
      setEstado(estadoData);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setActualizando(false);
      setCargando(false);
    }
  }, [estudianteId, user?.semestre]);

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  const pendientes = useMemo(
    () => comprobantes.filter((c) => c.estado === 'pendiente').length,
    [comprobantes],
  );
  const aprobados = useMemo(
    () => comprobantes.filter((c) => c.estado === 'aprobado').length,
    [comprobantes],
  );

  const hitosAprobados = estado?.hitos.filter((h) => h.aprobado).length ?? 0;
  const solvente = estado?.solvente ?? false;

  const abrirModal = () => {
    setForm(formularioVacio);
    setFormError('');
    setNotificacion('');
    setShowModal(true);
  };

  const seleccionarHito = (hitoId: string) => {
    const hito = hitos.find((h) => String(h.id) === hitoId);
    setForm((f) => ({
      ...f,
      hitoId,
      alcance: 'hito',
      monto: hito ? String(hito.monto) : f.monto,
    }));
  };

  const leerArchivo = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files && e.target.files[0];
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) {
      setFormError('Selecciona un archivo de imagen válido.');
      return;
    }
    if (archivo.size > 8 * 1024 * 1024) {
      setFormError('La imagen no debe superar los 8 MB.');
      return;
    }
    const lector = new FileReader();
    lector.onload = () => {
      setForm((f) => ({ ...f, imagen: String(lector.result || '') }));
      setFormError('');
    };
    lector.onerror = () => setFormError('No se pudo leer la imagen seleccionada.');
    lector.readAsDataURL(archivo);
  };

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');
    if (!form.imagen) {
      setFormError('Adjunta la imagen del comprobante.');
      return;
    }
    if (form.alcance === 'hito' && !form.hitoId) {
      setFormError('Selecciona el hito al que corresponde el pago.');
      return;
    }
    setEnviando(true);
    try {
      await solvenciaApi.crearComprobante({
        estudianteId,
        semestreId: semestreId ?? null,
        hitoId: form.alcance === 'hito' ? Number(form.hitoId) : null,
        alcance: form.alcance,
        monto: Number(form.monto) || 0,
        imagen: form.imagen,
        observaciones: form.observaciones.trim() || undefined,
      });
      setShowModal(false);
      setNotificacion('Comprobante enviado. Quedará pendiente hasta su revisión.');
      await cargarDatos();
    } catch (e) {
      setFormError(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <DashboardLayout userType="estudiante" userName={user?.nombreCompleto || 'Estudiante'}>
      <div className="ext-page">
        <div className="ext-header">
          <div>
            <h1>Solvencia y Comprobantes</h1>
            <p className="ext-sub">
              Sube tus comprobantes de pago por hito y consulta el estado de tu solvencia semestral.
            </p>
          </div>
          <div className="ext-actions">
            <button className="add-button" onClick={() => void cargarDatos()} disabled={actualizando}>
              <span className="material-icons">refresh</span>
              {actualizando ? 'Actualizando...' : 'Actualizar'}
            </button>
            <button className="add-button" onClick={abrirModal}>
              <span className="material-icons">upload_file</span>
              Subir Comprobante
            </button>
          </div>
        </div>

        {cargando ? (
          <div className="ext-empty">
            <span className="material-icons">hourglass_empty</span>
            <h3>Cargando solvencia</h3>
            <p>Consultando tus hitos y comprobantes.</p>
          </div>
        ) : (
          <>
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
              <div className="ext-stat" style={{ '--stat-color': solvente ? '#16a34a' : '#dc2626' } as CSSProperties}>
                <span className="ext-stat-icon">
                  <span className="material-icons">{solvente ? 'verified_user' : 'gpp_bad'}</span>
                </span>
                <div><strong>{solvente ? 'Solvente' : 'No solvente'}</strong><span>Estado del semestre</span></div>
              </div>
              <div className="ext-stat" style={{ '--stat-color': '#0ea5e9' } as CSSProperties}>
                <span className="ext-stat-icon"><span className="material-icons">task_alt</span></span>
                <div><strong>{hitosAprobados}/{estado?.hitos.length ?? 0}</strong><span>Hitos aprobados</span></div>
              </div>
              <div className="ext-stat" style={{ '--stat-color': '#f59e0b' } as CSSProperties}>
                <span className="ext-stat-icon"><span className="material-icons">pending_actions</span></span>
                <div><strong>{pendientes}</strong><span>Comprobantes pendientes</span></div>
              </div>
              <div className="ext-stat" style={{ '--stat-color': '#7c3aed' } as CSSProperties}>
                <span className="ext-stat-icon"><span className="material-icons">fact_check</span></span>
                <div><strong>{aprobados}</strong><span>Comprobantes aprobados</span></div>
              </div>
            </div>

            <div className="ext-grid">
              <div className="ext-card">
                <div className="ext-card-head">
                  <div>
                    <h2>Hitos del semestre</h2>
                    <p>{user?.semestre ? `Semestre ${user.semestre}` : 'Semestre actual'}</p>
                  </div>
                </div>
                <div className="ext-list">
                  {hitos.length === 0 ? (
                    <div className="ext-empty">
                      <span className="material-icons">event_busy</span>
                      <h3>Sin hitos</h3>
                      <p>No hay hitos configurados para tu semestre.</p>
                    </div>
                  ) : (
                    hitos.map((hito) => {
                      const detalle = estado?.hitos.find((h) => h.hitoId === hito.id);
                      const aprobado = detalle?.aprobado ?? false;
                      return (
                        <div key={hito.id} className="ext-list-item">
                          <span className="ext-list-icon"><span className="material-icons">flag</span></span>
                          <div className="ext-list-body">
                            <strong>{hito.etiqueta}</strong>
                            <span>Hito {hito.numero} · {formatearMonto(hito.monto)}</span>
                            <span>{hito.fechaLimite ? `Límite: ${hito.fechaLimite}` : 'Sin fecha límite'}</span>
                            <span>
                              {hito.tipo === 'induccion' ? 'Inducción' : 'Evaluación'}
                              {hito.duracion ? ` · ${hito.duracion}` : ''}
                              {` · Nota continua ${Number(hito.notaContinuaMax).toFixed(2)} / procesual ${Number(hito.notaProcesualMax).toFixed(2)}`}
                            </span>
                          </div>
                          <span className={`ext-pill ${aprobado ? 'confirmada' : 'pendiente'}`}>
                            {aprobado ? 'Aprobado' : 'Pendiente'}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="ext-card">
                <div className="ext-card-head">
                  <div>
                    <h2>Mis comprobantes</h2>
                    <p>Historial de pagos enviados y su estado de revisión.</p>
                  </div>
                </div>
                <div className="ext-list">
                  {comprobantes.length === 0 ? (
                    <div className="ext-empty">
                      <span className="material-icons">receipt_long</span>
                      <h3>Sin comprobantes</h3>
                      <p>Sube tu primer comprobante para iniciar la revisión.</p>
                    </div>
                  ) : (
                    comprobantes.map((comprobante) => (
                      <div key={comprobante.id} className="ext-list-item">
                        <span className="ext-list-icon"><span className="material-icons">receipt</span></span>
                        <div className="ext-list-body">
                          <strong>{comprobante.hito || (comprobante.alcance === 'semestre' ? 'Semestre completo' : 'Comprobante')}</strong>
                          <span>{formatearMonto(comprobante.monto)} · {comprobante.fecha}</span>
                          <span>{comprobante.observaciones || 'Sin observaciones'}</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-end' }}>
                          <span className={`ext-pill ${clasesEstado[comprobante.estado]}`}>
                            {etiquetasEstado[comprobante.estado]}
                          </span>
                          {comprobante.imagen && (
                            <button
                              type="button"
                              className="view-all-button"
                              onClick={() => setVerImagen(comprobante)}
                            >
                              Ver imagen
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {showModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h2>Subir Comprobante</h2>
                  <p className="ext-sub" style={{ marginTop: '0.2rem' }}>
                    Adjunta la imagen del pago para que sea revisada.
                  </p>
                </div>
                <button className="close-button" onClick={() => setShowModal(false)}>
                  <span className="material-icons">close</span>
                </button>
              </div>
              <form onSubmit={enviar}>
                <div className="modal-body">
                  {formError && (
                    <div className="ext-form-note">
                      <span className="material-icons">error_outline</span>
                      <span>{formError}</span>
                    </div>
                  )}
                  <div className="form-group">
                    <label htmlFor="comp-alcance">Alcance del pago*</label>
                    <select
                      id="comp-alcance"
                      value={form.alcance}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          alcance: e.target.value as 'hito' | 'semestre',
                          hitoId: e.target.value === 'semestre' ? '' : f.hitoId,
                        }))
                      }
                    >
                      <option value="hito">Pago por hito</option>
                      <option value="semestre">Pago de semestre completo</option>
                    </select>
                  </div>
                  {form.alcance === 'hito' && (
                    <div className="form-group">
                      <label htmlFor="comp-hito">Hito*</label>
                      <select
                        id="comp-hito"
                        value={form.hitoId}
                        onChange={(e) => seleccionarHito(e.target.value)}
                        required
                      >
                        <option value="">Seleccionar hito</option>
                        {hitos.map((hito) => (
                          <option key={hito.id} value={hito.id}>
                            {hito.etiqueta} · {formatearMonto(hito.monto)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="form-group">
                    <label htmlFor="comp-monto">Monto (Bs)</label>
                    <input
                      id="comp-monto"
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.monto}
                      onChange={(e) => setForm((f) => ({ ...f, monto: e.target.value }))}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="comp-imagen">Imagen del comprobante*</label>
                    <input id="comp-imagen" type="file" accept="image/*" onChange={leerArchivo} required />
                  </div>
                  {form.imagen && (
                    <div className="ext-card" style={{ marginTop: '0.5rem' }}>
                      <div className="ext-card-head">
                        <div><h2>Vista previa</h2></div>
                      </div>
                      <img
                        src={form.imagen}
                        alt="Vista previa del comprobante"
                        style={{ maxWidth: '100%', borderRadius: 10, maxHeight: 260, objectFit: 'contain' }}
                      />
                    </div>
                  )}
                  <div className="form-group">
                    <label htmlFor="comp-obs">Observaciones</label>
                    <input
                      id="comp-obs"
                      type="text"
                      value={form.observaciones}
                      onChange={(e) => setForm((f) => ({ ...f, observaciones: e.target.value }))}
                      placeholder="Opcional"
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="cancel-button" onClick={() => setShowModal(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="submit-button" disabled={enviando}>
                    {enviando ? 'Enviando...' : 'Enviar Comprobante'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {verImagen && (
          <div className="modal-overlay" onClick={() => setVerImagen(null)}>
            <div className="modal-content" style={{ maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h2>Comprobante</h2>
                  <p className="ext-sub" style={{ marginTop: '0.2rem' }}>
                    {verImagen.hito || 'Semestre completo'} · {formatearMonto(verImagen.monto)}
                  </p>
                </div>
                <button className="close-button" onClick={() => setVerImagen(null)}>
                  <span className="material-icons">close</span>
                </button>
              </div>
              <div className="modal-body">
                <img
                  src={verImagen.imagen}
                  alt="Comprobante de pago"
                  style={{ maxWidth: '100%', borderRadius: 10, maxHeight: '70vh', objectFit: 'contain' }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default EstudianteComprobantes;
