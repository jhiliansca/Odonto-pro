import React, { useCallback, useEffect, useMemo, useState } from 'react';
import DashboardLayout from '../DashboardLayout';
import ConfirmDialog from '../../ui/ConfirmDialog';
import { useCurrentUserName } from '../../../hooks/useCurrentUser';
import { soporteApi } from '../../../services/soporteApi';
import type { ConfiguracionItem } from '../../../services/soporteApi';
import { solvenciaApi } from '../../../services/solvenciaApi';
import type { Hito } from '../../../services/solvenciaApi';
import { catalogoApi } from '../../../services/catalogoApi';
import type { Semestre } from '../../../services/catalogoApi';
import './Configuracion.css';

type Categoria = 'general' | 'seguridad' | 'notificaciones' | 'sistema' | 'hitos';

const TABS: { valor: Categoria; etiqueta: string; icono: string; titulo: string }[] = [
  { valor: 'general', etiqueta: 'General', icono: 'settings', titulo: 'Configuración General' },
  { valor: 'seguridad', etiqueta: 'Seguridad', icono: 'security', titulo: 'Configuración de Seguridad' },
  { valor: 'notificaciones', etiqueta: 'Notificaciones', icono: 'notifications', titulo: 'Configuración de Notificaciones' },
  { valor: 'sistema', etiqueta: 'Sistema', icono: 'computer', titulo: 'Configuración del Sistema' },
  { valor: 'hitos', etiqueta: 'Hitos de pago', icono: 'flag', titulo: 'Hitos de Solvencia' },
];

interface FormularioHito {
  semestreId: string;
  numero: string;
  etiqueta: string;
  monto: string;
  fechaLimite: string;
  duracion: string;
  tipo: 'induccion' | 'evaluacion';
  notaContinuaMax: string;
  notaProcesualMax: string;
  activo: boolean;
}

const formularioHitoVacio: FormularioHito = {
  semestreId: '',
  numero: '',
  etiqueta: '',
  monto: '',
  fechaLimite: '',
  duracion: '',
  tipo: 'evaluacion',
  notaContinuaMax: '15',
  notaProcesualMax: '10',
  activo: true,
};

const Configuracion: React.FC = () => {
  const userName = useCurrentUserName('Administrador');
  const [activeTab, setActiveTab] = useState<Categoria>('general');
  const [items, setItems] = useState<ConfiguracionItem[]>([]);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const [semestres, setSemestres] = useState<Semestre[]>([]);
  const [hitos, setHitos] = useState<Hito[]>([]);
  const [hitosCargando, setHitosCargando] = useState(false);
  const [hitoError, setHitoError] = useState<string | null>(null);
  const [hitoMensaje, setHitoMensaje] = useState<string | null>(null);
  const [formHito, setFormHito] = useState<FormularioHito>(formularioHitoVacio);
  const [editandoHito, setEditandoHito] = useState<Hito | null>(null);
  const [guardandoHito, setGuardandoHito] = useState(false);
  const [hitoAEliminar, setHitoAEliminar] = useState<Hito | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const datos = await soporteApi.configuracion();
      setItems(datos);
      setValores(Object.fromEntries(datos.map((item) => [item.id, item.valor ?? ''])));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la configuración.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const cargarHitos = useCallback(async () => {
    setHitosCargando(true);
    setHitoError(null);
    try {
      const [semestresData, hitosData] = await Promise.all([
        catalogoApi.semestres(),
        solvenciaApi.hitos(),
      ]);
      setSemestres(semestresData);
      setHitos(hitosData);
      setFormHito((anterior) =>
        anterior.semestreId || !semestresData.length
          ? anterior
          : { ...anterior, semestreId: String(semestresData[0].id) },
      );
    } catch (err) {
      setHitoError(err instanceof Error ? err.message : 'No se pudieron cargar los hitos.');
    } finally {
      setHitosCargando(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'hitos') void cargarHitos();
  }, [activeTab, cargarHitos]);

  const cancelarEdicionHito = () => {
    setEditandoHito(null);
    setFormHito((anterior) => ({ ...formularioHitoVacio, semestreId: anterior.semestreId }));
    setHitoError(null);
  };

  const editarHito = (hito: Hito) => {
    setEditandoHito(hito);
    setHitoMensaje(null);
    setHitoError(null);
    setFormHito({
      semestreId: String(hito.semestreId),
      numero: String(hito.numero),
      etiqueta: hito.etiqueta,
      monto: String(hito.monto),
      fechaLimite: hito.fechaLimiteISO ? String(hito.fechaLimiteISO).slice(0, 10) : '',
      duracion: hito.duracion ?? '',
      tipo: hito.tipo === 'induccion' ? 'induccion' : 'evaluacion',
      notaContinuaMax: String(hito.notaContinuaMax ?? 15),
      notaProcesualMax: String(hito.notaProcesualMax ?? 10),
      activo: Boolean(hito.activo),
    });
  };

  const guardarHito = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHitoError(null);
    setHitoMensaje(null);
    if (!formHito.semestreId || !formHito.etiqueta.trim()) {
      setHitoError('Selecciona un semestre e ingresa una etiqueta.');
      return;
    }
    setGuardandoHito(true);
    try {
      const payload = {
        semestreId: Number(formHito.semestreId),
        numero: formHito.numero ? Number(formHito.numero) : undefined,
        etiqueta: formHito.etiqueta.trim(),
        monto: Number(formHito.monto) || 0,
        fechaLimite: formHito.fechaLimite || null,
        duracion: formHito.duracion.trim() || null,
        tipo: formHito.tipo,
        notaContinuaMax: Number(formHito.notaContinuaMax) || 0,
        notaProcesualMax: Number(formHito.notaProcesualMax) || 0,
        activo: formHito.activo,
      };
      if (editandoHito) {
        await solvenciaApi.actualizarHito(editandoHito.id, payload);
        setHitoMensaje('Hito actualizado correctamente.');
      } else {
        await solvenciaApi.crearHito(payload);
        setHitoMensaje('Hito creado correctamente.');
      }
      const semestreActual = formHito.semestreId;
      setEditandoHito(null);
      setFormHito({ ...formularioHitoVacio, semestreId: semestreActual });
      await cargarHitos();
    } catch (err) {
      setHitoError(err instanceof Error ? err.message : 'No se pudo guardar el hito.');
    } finally {
      setGuardandoHito(false);
    }
  };

  const eliminarHito = async () => {
    if (!hitoAEliminar) return;
    try {
      await solvenciaApi.eliminarHito(hitoAEliminar.id);
      setHitoAEliminar(null);
      setHitoMensaje('Hito eliminado.');
      if (editandoHito?.id === hitoAEliminar.id) cancelarEdicionHito();
      await cargarHitos();
    } catch (err) {
      setHitoAEliminar(null);
      setHitoError(err instanceof Error ? err.message : 'No se pudo eliminar el hito.');
    }
  };

  const seccion = TABS.find((tab) => tab.valor === activeTab) ?? TABS[0];
  const visibles = useMemo(() => items.filter((item) => item.categoria === activeTab), [items, activeTab]);

  const guardar = async (item: ConfiguracionItem, valor: string) => {
    setGuardando(item.id);
    setMensaje(null);
    try {
      const actualizado = await soporteApi.actualizarConfiguracion(item.id, valor);
      setItems((anteriores) => anteriores.map((entrada) => (entrada.id === item.id ? actualizado : entrada)));
      setValores((anteriores) => ({ ...anteriores, [item.id]: actualizado.valor ?? '' }));
      setMensaje(`${item.nombre} actualizado correctamente.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cambio.');
    } finally {
      setGuardando(null);
    }
  };

  const control = (item: ConfiguracionItem) => {
    const valor = valores[item.id] ?? '';
    if (item.tipo === 'toggle') {
      return (
        <span className="toggle-switch">
          <input
            type="checkbox"
            checked={valor === '1'}
            disabled={guardando === item.id}
            onChange={(event) => {
              const nuevo = event.target.checked ? '1' : '0';
              setValores((anteriores) => ({ ...anteriores, [item.id]: nuevo }));
              void guardar(item, nuevo);
            }}
          />
          <label aria-label={item.nombre} />
        </span>
      );
    }
    if (item.tipo === 'select') {
      return (
        <select
          className="config-select"
          value={valor}
          disabled={guardando === item.id}
          onChange={(event) => {
            setValores((anteriores) => ({ ...anteriores, [item.id]: event.target.value }));
            void guardar(item, event.target.value);
          }}
        >
          {(item.opciones || []).map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
        </select>
      );
    }
    return (
      <input
        className={item.tipo === 'numero' ? 'config-number-input' : 'config-text-input'}
        type={item.tipo === 'numero' ? 'number' : 'text'}
        value={valor}
        disabled={guardando === item.id}
        onChange={(event) => setValores((anteriores) => ({ ...anteriores, [item.id]: event.target.value }))}
        onBlur={() => {
          if (valor !== item.valor) void guardar(item, valor);
        }}
      />
    );
  };

  return (
    <DashboardLayout userType="administrador" userName={userName}>
      <div className="configuracion-container">
        <div className="page-header">
          <h1>Configuración del Sistema</h1>
          <button type="button" className="view-all-button" onClick={() => void cargar()} disabled={cargando}>
            {cargando ? 'Cargando...' : 'Actualizar'}
          </button>
        </div>

        {error && <div className="no-results" role="alert"><span className="material-icons">error_outline</span><p>{error}</p></div>}
        {mensaje && <div className="section-description">{mensaje}</div>}

        <div className="config-layout">
          <div className="config-sidebar">
            <div className="config-tabs">
              {TABS.map((tab) => (
                <button
                  key={tab.valor}
                  type="button"
                  className={`config-tab ${activeTab === tab.valor ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.valor)}
                >
                  <span className="material-icons">{tab.icono}</span>
                  {tab.etiqueta}
                </button>
              ))}
            </div>
          </div>

          <div className="config-content">
            {activeTab === 'hitos' ? (
              <div className="config-section">
                <h2 className="section-title">{seccion.titulo}</h2>
                <p className="section-description">
                  Define los hitos y montos de pago por semestre. Los cambios afectan el cálculo de solvencia de los estudiantes.
                </p>

                {hitoError && (
                  <div className="no-results" role="alert">
                    <span className="material-icons">error_outline</span>
                    <p>{hitoError}</p>
                  </div>
                )}
                {hitoMensaje && <div className="section-description">{hitoMensaje}</div>}

                <form className="hitos-form" onSubmit={guardarHito}>
                  <div className="hitos-grid">
                    <label className="hitos-field">
                      <span>Semestre*</span>
                      <select
                        className="config-select"
                        value={formHito.semestreId}
                        onChange={(e) => setFormHito((f) => ({ ...f, semestreId: e.target.value }))}
                        required
                      >
                        <option value="">Seleccionar semestre</option>
                        {semestres.map((semestre) => (
                          <option key={semestre.id} value={semestre.id}>{semestre.etiqueta}</option>
                        ))}
                      </select>
                    </label>
                    <label className="hitos-field">
                      <span>Número</span>
                      <input
                        className="config-number-input"
                        type="number"
                        min="1"
                        value={formHito.numero}
                        onChange={(e) => setFormHito((f) => ({ ...f, numero: e.target.value }))}
                        placeholder="Auto"
                      />
                    </label>
                    <label className="hitos-field">
                      <span>Etiqueta*</span>
                      <input
                        className="config-text-input"
                        type="text"
                        value={formHito.etiqueta}
                        onChange={(e) => setFormHito((f) => ({ ...f, etiqueta: e.target.value }))}
                        placeholder="Ej. Hito 1"
                        required
                      />
                    </label>
                    <label className="hitos-field">
                      <span>Monto (Bs)</span>
                      <input
                        className="config-number-input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={formHito.monto}
                        onChange={(e) => setFormHito((f) => ({ ...f, monto: e.target.value }))}
                        placeholder="0.00"
                      />
                    </label>
                    <label className="hitos-field">
                      <span>Fecha límite</span>
                      <input
                        className="config-text-input"
                        type="date"
                        value={formHito.fechaLimite}
                        onChange={(e) => setFormHito((f) => ({ ...f, fechaLimite: e.target.value }))}
                      />
                    </label>
                    <label className="hitos-field">
                      <span>Duración</span>
                      <input
                        className="config-text-input"
                        type="text"
                        value={formHito.duracion}
                        onChange={(e) => setFormHito((f) => ({ ...f, duracion: e.target.value }))}
                        placeholder="Ej. 2 semanas"
                      />
                    </label>
                    <label className="hitos-field">
                      <span>Tipo</span>
                      <select
                        className="config-select"
                        value={formHito.tipo}
                        onChange={(e) =>
                          setFormHito((f) => ({ ...f, tipo: e.target.value === 'induccion' ? 'induccion' : 'evaluacion' }))
                        }
                      >
                        <option value="evaluacion">Evaluación</option>
                        <option value="induccion">Inducción</option>
                      </select>
                    </label>
                    <label className="hitos-field">
                      <span>Nota continua máx.</span>
                      <input
                        className="config-number-input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={formHito.notaContinuaMax}
                        onChange={(e) => setFormHito((f) => ({ ...f, notaContinuaMax: e.target.value }))}
                      />
                    </label>
                    <label className="hitos-field">
                      <span>Nota procesual máx.</span>
                      <input
                        className="config-number-input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={formHito.notaProcesualMax}
                        onChange={(e) => setFormHito((f) => ({ ...f, notaProcesualMax: e.target.value }))}
                      />
                    </label>
                    <label className="hitos-check">
                      <input
                        type="checkbox"
                        checked={formHito.activo}
                        onChange={(e) => setFormHito((f) => ({ ...f, activo: e.target.checked }))}
                      />
                      <span>Activo</span>
                    </label>
                  </div>
                  <div className="hitos-actions">
                    {editandoHito && (
                      <button type="button" className="cancel-button" onClick={cancelarEdicionHito}>
                        Cancelar
                      </button>
                    )}
                    <button type="submit" className="submit-button" disabled={guardandoHito}>
                      {guardandoHito ? 'Guardando...' : editandoHito ? 'Guardar cambios' : 'Agregar hito'}
                    </button>
                  </div>
                </form>

                <div className="config-items">
                  {hitosCargando ? (
                    <div className="no-results">
                      <span className="material-icons">hourglass_empty</span>
                      <p>Cargando hitos...</p>
                    </div>
                  ) : hitos.length === 0 ? (
                    <div className="no-results">
                      <span className="material-icons">flag</span>
                      <p>No hay hitos registrados. Agrega el primero con el formulario.</p>
                    </div>
                  ) : (
                    hitos.map((hito) => (
                      <div key={hito.id} className="config-item">
                        <div className="config-item-info">
                          <h3 className="config-item-title">Hito {hito.numero} · {hito.etiqueta}</h3>
                          <p className="config-item-description">
                            {hito.semestre} · Bs {Number(hito.monto).toFixed(2)} · Límite {hito.fechaLimite || '—'} ·{' '}
                            {hito.tipo === 'induccion' ? 'Inducción' : 'Evaluación'}
                            {hito.duracion ? ` · ${hito.duracion}` : ''} · Nota continua {Number(hito.notaContinuaMax).toFixed(2)} / procesual{' '}
                            {Number(hito.notaProcesualMax).toFixed(2)} · {hito.activo ? 'Activo' : 'Inactivo'}
                          </p>
                        </div>
                        <div className="config-item-control">
                          <button type="button" className="view-all-button" onClick={() => editarHito(hito)}>
                            Editar
                          </button>
                          <button type="button" className="cancel-button" onClick={() => setHitoAEliminar(hito)}>
                            Eliminar
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="config-section">
                <h2 className="section-title">{seccion.titulo}</h2>
                <p className="section-description">
                  {visibles.length
                    ? 'Parámetros registrados en la fuente de datos. Los cambios se guardan automáticamente.'
                    : 'No hay registros reales registrados.'}
                </p>

                <div className="config-items">
                  {visibles.map((item) => (
                    <div key={item.id} className="config-item">
                      <div className="config-item-info">
                        <h3 className="config-item-title">{item.nombre}</h3>
                        <p className="config-item-description">{item.descripcion || item.id}</p>
                      </div>
                      <div className="config-item-control">{control(item)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {hitoAEliminar && (
        <ConfirmDialog
          title="Eliminar hito"
          message={`¿Deseas eliminar el hito "${hitoAEliminar.etiqueta}"? Los comprobantes asociados quedarán sin hito.`}
          confirmLabel="Eliminar"
          onConfirm={() => void eliminarHito()}
          onCancel={() => setHitoAEliminar(null)}
        />
      )}
    </DashboardLayout>
  );
};

export default Configuracion;
