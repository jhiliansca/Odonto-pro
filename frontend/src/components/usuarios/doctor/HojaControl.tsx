import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import DashboardLayout from '../DashboardLayout';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import { hojaControlApi } from '../../../services/hojaControlApi';
import type { HojaControl, LineaHoja } from '../../../services/hojaControlApi';
import { solvenciaApi } from '../../../services/solvenciaApi';
import type { EstudianteSolvencia, SolvenciaEstado } from '../../../services/solvenciaApi';
import { catalogoApi } from '../../../services/catalogoApi';
import type { Material, Procedimiento, Semestre } from '../../../services/catalogoApi';
import '../RoleExtra.css';
import './HojaControl.css';

const formatoNumero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

const etiquetasEstado: Record<HojaControl['estado'], string> = {
  borrador: 'Borrador',
  autorizada: 'Autorizada',
  despachada: 'Despachada',
};

const clasesEstado: Record<HojaControl['estado'], string> = {
  borrador: 'pendiente',
  autorizada: 'confirmada',
  despachada: 'entregado',
};

interface FormularioHoja {
  estudianteId: string;
  procedimientoId: string;
  gestion: string;
}

interface FilaExtra {
  materialId: string;
  cantidad: string;
}

const formularioVacio: FormularioHoja = {
  estudianteId: '',
  procedimientoId: '',
  gestion: 'II-2026',
};

const extrasVacios: FilaExtra[] = [
  { materialId: '', cantidad: '1' },
  { materialId: '', cantidad: '1' },
];

function mensajeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado al consultar las hojas de control.';
}

function formatearNumero(valor: number): string {
  const numero = Number(valor);
  return formatoNumero.format(Number.isFinite(numero) ? numero : 0);
}

const DocenteHojaControl = () => {
  const user = useCurrentUser();
  const docenteId = user?.id ?? 0;

  const [hojas, setHojas] = useState<HojaControl[]>([]);
  const [estudiantes, setEstudiantes] = useState<EstudianteSolvencia[]>([]);
  const [materiales, setMateriales] = useState<Material[]>([]);
  const [procedimientos, setProcedimientos] = useState<Procedimiento[]>([]);
  const [semestres, setSemestres] = useState<Semestre[]>([]);
  const [seleccion, setSeleccion] = useState<HojaControl | null>(null);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');
  const [notificacion, setNotificacion] = useState('');
  const [accionando, setAccionando] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<FormularioHoja>(formularioVacio);
  const [formError, setFormError] = useState('');
  const [creando, setCreando] = useState(false);
  const [estadoEstudiante, setEstadoEstudiante] = useState<SolvenciaEstado | null>(null);
  const [asignaturaIdSel, setAsignaturaIdSel] = useState<number | null>(null);

  const [extras, setExtras] = useState<FilaExtra[]>(extrasVacios);
  const [agregandoIdx, setAgregandoIdx] = useState<number | null>(null);

  const cargarTodo = useCallback(async () => {
    setActualizando(true);
    setError('');
    try {
      const [hojasData, estudiantesData, materialesData, procedimientosData, semestresData] = await Promise.all([
        hojaControlApi.listar({ docenteId }),
        solvenciaApi.estudiantes(),
        catalogoApi.materiales(),
        catalogoApi.procedimientos(),
        catalogoApi.semestres(),
      ]);
      setHojas(hojasData);
      setEstudiantes(estudiantesData);
      setMateriales(materialesData.filter((m) => m.activo !== 0));
      setProcedimientos(procedimientosData);
      setSemestres(semestresData);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setActualizando(false);
      setCargando(false);
    }
  }, [docenteId]);

  useEffect(() => {
    void cargarTodo();
  }, [cargarTodo]);

  const recargarLista = useCallback(async () => {
    try {
      const hojasData = await hojaControlApi.listar({ docenteId });
      setHojas(hojasData);
    } catch {
      // la lista se reintenta en la próxima acción
    }
  }, [docenteId]);

  const abrirHoja = useCallback(async (id: number) => {
    setError('');
    try {
      const detalle = await hojaControlApi.obtener(id);
      setSeleccion(detalle);
      setExtras(extrasVacios.map((fila) => ({ ...fila })));
    } catch (e) {
      setError(mensajeError(e));
    }
  }, []);

  const procedimientoSel = useMemo(
    () => procedimientos.find((p) => String(p.id) === form.procedimientoId) || null,
    [procedimientos, form.procedimientoId],
  );

  const semestreSel = useMemo(
    () => (procedimientoSel ? semestres.find((s) => s.numero === procedimientoSel.semestreNumero) || null : null),
    [procedimientoSel, semestres],
  );

  useEffect(() => {
    if (!showModal || !procedimientoSel) {
      setEstadoEstudiante(null);
      setAsignaturaIdSel(null);
      return;
    }
    let activo = true;
    catalogoApi
      .asignaturas(procedimientoSel.semestreNumero)
      .then((lista) => {
        if (!activo) return;
        const encontrada = lista.find((a) => a.asignatura === procedimientoSel.asignatura);
        setAsignaturaIdSel(encontrada ? encontrada.id : null);
      })
      .catch(() => {
        if (activo) setAsignaturaIdSel(null);
      });
    const estudianteId = Number(form.estudianteId);
    if (estudianteId && semestreSel) {
      solvenciaApi
        .estado(estudianteId, semestreSel.id)
        .then((estado) => {
          if (activo) setEstadoEstudiante(estado);
        })
        .catch(() => {
          if (activo) setEstadoEstudiante(null);
        });
    } else {
      setEstadoEstudiante(null);
    }
    return () => {
      activo = false;
    };
  }, [showModal, procedimientoSel, semestreSel, form.estudianteId]);

  const totales = useMemo(
    () => ({
      total: hojas.length,
      borradores: hojas.filter((h) => h.estado === 'borrador').length,
      autorizadas: hojas.filter((h) => h.estado === 'autorizada').length,
      despachadas: hojas.filter((h) => h.estado === 'despachada').length,
    }),
    [hojas],
  );

  const abrirNuevo = () => {
    setForm(formularioVacio);
    setFormError('');
    setNotificacion('');
    setEstadoEstudiante(null);
    setShowModal(true);
  };

  const crearHoja = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');
    const estudianteId = Number(form.estudianteId);
    if (!estudianteId) {
      setFormError('Selecciona un estudiante.');
      return;
    }
    if (!procedimientoSel) {
      setFormError('Selecciona un procedimiento del catálogo.');
      return;
    }
    setCreando(true);
    try {
      const creada = await hojaControlApi.crear({
        docenteId,
        estudianteId,
        semestreId: semestreSel ? semestreSel.id : null,
        asignaturaId: asignaturaIdSel,
        procedimientoId: procedimientoSel.id,
        gestion: form.gestion.trim() || 'II-2026',
        hito: 'Hito 1',
        tratamiento: procedimientoSel.procedimiento,
      });
      setShowModal(false);
      setSeleccion(creada);
      setNotificacion('Hoja de control creada con los insumos del procedimiento.');
      await recargarLista();
    } catch (e) {
      setFormError(mensajeError(e));
    } finally {
      setCreando(false);
    }
  };

  const refrescarDetalle = async (hojaId: number) => {
    const detalle = await hojaControlApi.obtener(hojaId);
    setSeleccion(detalle);
    await recargarLista();
    return detalle;
  };

  const ejecutarAccion = async (mensaje: string, accion: () => Promise<void>) => {
    if (!seleccion) return;
    setAccionando(true);
    setError('');
    try {
      await accion();
      await refrescarDetalle(seleccion.id);
      setNotificacion(mensaje);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setAccionando(false);
    }
  };

  const autorizarLinea = (linea: LineaHoja) =>
    ejecutarAccion('Insumo autorizado correctamente.', async () => {
      if (!seleccion) return;
      await hojaControlApi.autorizar(seleccion.id, linea.id);
    });

  const despacharLinea = (linea: LineaHoja) =>
    ejecutarAccion('Insumo despachado y stock descontado.', async () => {
      if (!seleccion) return;
      await hojaControlApi.despachar(seleccion.id, linea.id, user?.nombreCompleto);
    });

  const eliminarLinea = (linea: LineaHoja) =>
    ejecutarAccion('Insumo eliminado de la hoja.', async () => {
      if (!seleccion) return;
      await hojaControlApi.eliminarLinea(seleccion.id, linea.id);
    });

  const cambiarExtra = (indice: number, campo: keyof FilaExtra, valor: string) => {
    setExtras((actuales) =>
      actuales.map((fila, i) => (i === indice ? { ...fila, [campo]: valor } : fila)),
    );
  };

  const agregarExtra = async (indice: number) => {
    if (!seleccion) return;
    const fila = extras[indice];
    if (!fila.materialId) {
      setError('Selecciona un insumo para la fila adicional.');
      return;
    }
    setAgregandoIdx(indice);
    setError('');
    try {
      await hojaControlApi.agregarLinea(seleccion.id, {
        materialId: Number(fila.materialId),
        cantidad: Number(fila.cantidad) || 1,
        esExtra: true,
        hito: 'Extra',
        tratamiento: 'Insumo adicional',
      });
      await refrescarDetalle(seleccion.id);
      setExtras((actuales) => actuales.map((x, i) => (i === indice ? { ...x, materialId: '', cantidad: '1' } : x)));
      setNotificacion('Insumo adicional agregado a la hoja.');
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setAgregandoIdx(null);
    }
  };

  const solvente = seleccion?.solvenciaDetalle?.solvente ?? seleccion?.solvencia === 'solvente';
  const lineas = seleccion?.lineas ?? [];

  return (
    <DashboardLayout userType="doctor" userName={user?.nombreCompleto || 'Docente'}>
      <div className="ext-page">
        <div className="ext-header">
          <div>
            <h1>Hoja de Control de Insumos</h1>
            <p className="ext-sub">
              Registra los insumos por hito y tratamiento, autoriza su entrega y controla el despacho.
            </p>
          </div>
          <div className="ext-actions no-print">
            <button className="add-button" onClick={() => void cargarTodo()} disabled={actualizando}>
              <span className="material-icons">refresh</span>
              {actualizando ? 'Actualizando...' : 'Actualizar'}
            </button>
            <button className="add-button" onClick={abrirNuevo}>
              <span className="material-icons">note_add</span>
              Nueva Hoja
            </button>
          </div>
        </div>

        {cargando ? (
          <div className="ext-empty">
            <span className="material-icons">hourglass_empty</span>
            <h3>Cargando hojas de control</h3>
            <p>Consultando estudiantes, procedimientos e insumos.</p>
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
              <div className="ext-stat" style={{ '--stat-color': '#0ea5e9' } as CSSProperties}>
                <span className="ext-stat-icon"><span className="material-icons">description</span></span>
                <div><strong>{totales.total}</strong><span>Hojas registradas</span></div>
              </div>
              <div className="ext-stat" style={{ '--stat-color': '#f59e0b' } as CSSProperties}>
                <span className="ext-stat-icon"><span className="material-icons">edit_note</span></span>
                <div><strong>{totales.borradores}</strong><span>Borradores</span></div>
              </div>
              <div className="ext-stat" style={{ '--stat-color': '#7c3aed' } as CSSProperties}>
                <span className="ext-stat-icon"><span className="material-icons">verified</span></span>
                <div><strong>{totales.autorizadas}</strong><span>Autorizadas</span></div>
              </div>
              <div className="ext-stat" style={{ '--stat-color': '#16a34a' } as CSSProperties}>
                <span className="ext-stat-icon"><span className="material-icons">local_shipping</span></span>
                <div><strong>{totales.despachadas}</strong><span>Despachadas</span></div>
              </div>
            </div>

            <div className="ext-grid hc-grid">
              <div className="ext-card">
                <div className="ext-card-head">
                  <div>
                    <h2>Mis hojas</h2>
                    <p>Selecciona una hoja para revisar sus insumos.</p>
                  </div>
                </div>
                <div className="ext-list">
                  {hojas.length === 0 ? (
                    <div className="ext-empty">
                      <span className="material-icons">inbox</span>
                      <h3>Sin hojas</h3>
                      <p>Aún no has creado hojas de control.</p>
                    </div>
                  ) : (
                    hojas.map((hoja) => (
                      <button
                        key={hoja.id}
                        type="button"
                        className={`hc-list-item${seleccion?.id === hoja.id ? ' is-active' : ''}`}
                        onClick={() => void abrirHoja(hoja.id)}
                      >
                        <span className="ext-list-icon"><span className="material-icons">assignment</span></span>
                        <span className="ext-list-body">
                          <strong>{hoja.estudiante}</strong>
                          <span>{hoja.procedimiento || 'Sin procedimiento'}</span>
                          <span>{hoja.codigo || 'Sin código'} · {hoja.semestre || 'Sin semestre'} · {hoja.fecha}</span>
                        </span>
                        <span className={`ext-pill ${clasesEstado[hoja.estado]}`}>{etiquetasEstado[hoja.estado]}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="ext-card">
                {!seleccion ? (
                  <div className="ext-empty">
                    <span className="material-icons">touch_app</span>
                    <h3>Selecciona una hoja</h3>
                    <p>Elige una hoja del listado para ver y gestionar sus insumos.</p>
                  </div>
                ) : (
                  <>
                    <div className="ext-card-head">
                      <div>
                        <h2>{seleccion.estudiante}</h2>
                        <p>
                          {seleccion.procedimiento || 'Sin procedimiento'} · {seleccion.codigo || 'Sin código'} ·{' '}
                          {seleccion.semestre || 'Sin semestre'} · Gestión {seleccion.gestion}
                        </p>
                      </div>
                      <div className="ext-actions no-print">
                        <button className="view-all-button" onClick={() => window.print()}>
                          <span className="material-icons">print</span>
                          Imprimir / PDF
                        </button>
                      </div>
                    </div>

                    <div className={`hc-solvencia ${solvente ? 'ok' : 'warn'}`}>
                      <span className="material-icons">{solvente ? 'verified_user' : 'gpp_bad'}</span>
                      <span>
                        {solvente
                          ? 'Estudiante solvente: se pueden autorizar y despachar insumos.'
                          : 'Estudiante no solvente: el comprobante debe estar aprobado para autorizar insumos.'}
                      </span>
                    </div>

                    <div className="ext-table-wrap">
                      <table className="ext-table hc-table">
                        <thead>
                          <tr>
                            <th>Hito</th>
                            <th>Tratamiento</th>
                            <th>Insumos</th>
                            <th>Autorización</th>
                            <th>Fecha</th>
                            <th>Despacho</th>
                            <th aria-label="Acciones" className="no-print" />
                          </tr>
                        </thead>
                        <tbody>
                          {lineas.length === 0 ? (
                            <tr>
                              <td colSpan={7}>
                                <div className="ext-empty">
                                  <span className="material-icons">inventory_2</span>
                                  <h3>Sin insumos</h3>
                                  <p>Agrega insumos adicionales con los desplegables inferiores.</p>
                                </div>
                              </td>
                            </tr>
                          ) : (
                            lineas.map((linea) => (
                              <tr key={linea.id}>
                                <td className="ext-muted">{linea.hito || 'Hito 1'}</td>
                                <td className="ext-strong">{linea.tratamiento}</td>
                                <td>
                                  <div className="ext-name">
                                    <span className="ext-avatar">
                                      <span className="material-icons" style={{ fontSize: '1rem' }}>science</span>
                                    </span>
                                    <div>
                                      <strong>{linea.material || linea.insumo}</strong>
                                      <span>
                                        {formatearNumero(linea.cantidad)} {linea.unidad || linea.materialUnidad || ''}
                                        {linea.esExtra ? ' · adicional' : ''}
                                      </span>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  {linea.autorizado ? (
                                    <span className="ext-pill confirmada">Autorizado</span>
                                  ) : (
                                    <button
                                      type="button"
                                      className="view-all-button no-print"
                                      disabled={!solvente || accionando}
                                      title={solvente ? 'Autorizar insumo' : 'El estudiante no está solvente'}
                                      onClick={() => void autorizarLinea(linea)}
                                    >
                                      Autorizar
                                    </button>
                                  )}
                                </td>
                                <td className="ext-muted">{linea.fechaAutorizacion || '—'}</td>
                                <td>
                                  {linea.despachado ? (
                                    <span className="ext-pill entregado">{linea.fechaDespacho || 'Despachado'}</span>
                                  ) : (
                                    <button
                                      type="button"
                                      className="add-button no-print"
                                      style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}
                                      disabled={!linea.autorizado || accionando}
                                      onClick={() => void despacharLinea(linea)}
                                    >
                                      Despachar
                                    </button>
                                  )}
                                </td>
                                <td className="no-print">
                                  {!linea.despachado && (
                                    <button
                                      type="button"
                                      className="view-all-button"
                                      disabled={accionando}
                                      onClick={() => void eliminarLinea(linea)}
                                      aria-label="Eliminar insumo"
                                    >
                                      <span className="material-icons">delete</span>
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="hc-extra no-print">
                      <h3>Agregar insumos adicionales</h3>
                      <p className="ext-sub">Dos filas disponibles para insumos que no estaban en el procedimiento.</p>
                      {extras.map((fila, indice) => (
                        <div className="hc-extra-row" key={indice}>
                          <select
                            className="ext-select"
                            value={fila.materialId}
                            onChange={(e) => cambiarExtra(indice, 'materialId', e.target.value)}
                            aria-label={`Insumo adicional ${indice + 1}`}
                          >
                            <option value="">Seleccionar insumo</option>
                            {materiales.map((material) => (
                              <option key={material.id} value={material.id}>
                                {material.nombre} · {material.unidad}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            className="hc-qty"
                            value={fila.cantidad}
                            onChange={(e) => cambiarExtra(indice, 'cantidad', e.target.value)}
                            aria-label={`Cantidad insumo adicional ${indice + 1}`}
                          />
                          <button
                            type="button"
                            className="add-button"
                            disabled={agregandoIdx === indice}
                            onClick={() => void agregarExtra(indice)}
                          >
                            <span className="material-icons">add</span>
                            {agregandoIdx === indice ? 'Agregando...' : 'Agregar'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {showModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h2>Nueva Hoja de Control</h2>
                  <p className="ext-sub" style={{ marginTop: '0.2rem' }}>
                    Los insumos del procedimiento se cargan automáticamente.
                  </p>
                </div>
                <button className="close-button" onClick={() => setShowModal(false)}>
                  <span className="material-icons">close</span>
                </button>
              </div>
              <form onSubmit={crearHoja}>
                <div className="modal-body">
                  {formError && (
                    <div className="ext-form-note">
                      <span className="material-icons">error_outline</span>
                      <span>{formError}</span>
                    </div>
                  )}
                  <div className="form-group">
                    <label htmlFor="hc-estudiante">Estudiante*</label>
                    <select
                      id="hc-estudiante"
                      value={form.estudianteId}
                      onChange={(e) => setForm((f) => ({ ...f, estudianteId: e.target.value }))}
                      required
                    >
                      <option value="">Seleccionar estudiante</option>
                      {estudiantes.map((estudiante) => (
                        <option key={estudiante.id} value={estudiante.id}>
                          {estudiante.nombre} · {estudiante.codigo || 'Sin código'} · Semestre {estudiante.semestre || '—'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="hc-procedimiento">Procedimiento*</label>
                    <select
                      id="hc-procedimiento"
                      value={form.procedimientoId}
                      onChange={(e) => setForm((f) => ({ ...f, procedimientoId: e.target.value }))}
                      required
                    >
                      <option value="">Seleccionar procedimiento</option>
                      {procedimientos.map((procedimiento) => (
                        <option key={procedimiento.id} value={procedimiento.id}>
                          {procedimiento.procedimiento} · {procedimiento.asignatura} · {procedimiento.semestre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="hc-gestion">Gestión</label>
                    <input
                      id="hc-gestion"
                      type="text"
                      value={form.gestion}
                      onChange={(e) => setForm((f) => ({ ...f, gestion: e.target.value }))}
                      placeholder="II-2026"
                    />
                  </div>

                  {estadoEstudiante && (
                    <div className={`hc-solvencia ${estadoEstudiante.solvente ? 'ok' : 'warn'}`}>
                      <span className="material-icons">
                        {estadoEstudiante.solvente ? 'verified_user' : 'gpp_bad'}
                      </span>
                      <span>
                        {estadoEstudiante.solvente
                          ? 'El estudiante está solvente para este semestre.'
                          : 'El estudiante no está solvente: podrá crear la hoja, pero no autorizar hasta aprobar su comprobante.'}
                      </span>
                    </div>
                  )}

                  <div className="ext-form-note">
                    <span className="material-icons">info</span>
                    <span>La hoja se crea en estado borrador con los materiales requeridos del procedimiento.</span>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="cancel-button" onClick={() => setShowModal(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="submit-button" disabled={creando}>
                    {creando ? 'Creando...' : 'Crear Hoja'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default DocenteHojaControl;
