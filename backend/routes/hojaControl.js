"use strict";

const express = require("express");
const { query, one, transaction } = require("../db");
const { asyncHandler, httpError, requireFields, toInt, toNumber } = require("../utils");
const { calcularSolvencia } = require("./solvencia");

const router = express.Router();

const HOJA_SELECT = `
  SELECT
    h.id,
    h.docente_id AS docenteId,
    TRIM(CONCAT(COALESCE(d.nombre, ''), ' ', COALESCE(d.apellido, ''))) AS docente,
    h.estudiante_id AS estudianteId,
    TRIM(CONCAT(COALESCE(e.nombre, ''), ' ', COALESCE(e.apellido, ''))) AS estudiante,
    e.codigo AS codigo,
    h.asignatura_id AS asignaturaId,
    a.nombre AS asignatura,
    h.semestre_id AS semestreId,
    s.etiqueta AS semestre,
    h.procedimiento_id AS procedimientoId,
    pr.nombre AS procedimiento,
    h.gestion,
    h.solvencia,
    h.estado,
    DATE_FORMAT(h.created_at, '%d/%m/%Y %H:%i') AS fecha,
    h.created_at AS fechaISO
  FROM hojas_control h
  LEFT JOIN usuarios d ON d.id = h.docente_id
  LEFT JOIN usuarios e ON e.id = h.estudiante_id
  LEFT JOIN asignaturas a ON a.id = h.asignatura_id
  LEFT JOIN semestres s ON s.id = h.semestre_id
  LEFT JOIN procedimientos pr ON pr.id = h.procedimiento_id
`;

const LINEA_SELECT = `
  SELECT
    l.id,
    l.hoja_id AS hojaId,
    l.hito,
    l.tratamiento,
    l.insumo,
    l.material_id AS materialId,
    m.nombre AS material,
    m.unidad AS materialUnidad,
    CAST(l.cantidad AS DECIMAL(12,3)) AS cantidad,
    l.unidad,
    l.autorizado,
    DATE_FORMAT(l.fecha_autorizacion, '%d/%m/%Y') AS fechaAutorizacion,
    l.fecha_autorizacion AS fechaAutorizacionISO,
    l.despachado,
    DATE_FORMAT(l.fecha_despacho, '%d/%m/%Y %H:%i') AS fechaDespacho,
    l.fecha_despacho AS fechaDespachoISO,
    l.es_extra AS esExtra,
    l.orden
  FROM hoja_control_lineas l
  LEFT JOIN materiales m ON m.id = l.material_id
`;

async function getHoja(id) {
  const hoja = await one(`${HOJA_SELECT} WHERE h.id = ?`, [id]);
  if (!hoja) return null;
  const lineas = await query(`${LINEA_SELECT} WHERE l.hoja_id = ? ORDER BY l.orden ASC, l.id ASC`, [id]);
  const estado = await calcularSolvencia(hoja.estudianteId, hoja.semestreId);
  return {
    ...hoja,
    solvencia: estado.solvente ? "solvente" : "no_solvente",
    solvenciaDetalle: estado,
    lineas: lineas.map((linea) => ({
      ...linea,
      autorizado: Boolean(linea.autorizado),
      despachado: Boolean(linea.despachado),
      esExtra: Boolean(linea.esExtra),
    })),
  };
}

router.get(
  "/hoja-control",
  asyncHandler(async (req, res) => {
    const conditions = [];
    const params = [];
    if (req.query.docenteId) {
      conditions.push("h.docente_id = ?");
      params.push(toInt(req.query.docenteId));
    }
    if (req.query.estudianteId) {
      conditions.push("h.estudiante_id = ?");
      params.push(toInt(req.query.estudianteId));
    }
    if (req.query.semestreId) {
      conditions.push("h.semestre_id = ?");
      params.push(toInt(req.query.semestreId));
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    res.json(await query(`${HOJA_SELECT} ${where} ORDER BY h.id DESC`, params));
  })
);

router.get(
  "/hoja-control/:id",
  asyncHandler(async (req, res) => {
    const hoja = await getHoja(req.params.id);
    if (!hoja) throw httpError(404, "Hoja de control no encontrada");
    res.json(hoja);
  })
);

router.post(
  "/hoja-control",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    requireFields(body, ["docenteId", "estudianteId"]);
    const estudiante = await one("SELECT id FROM usuarios WHERE id = ? AND rol = 'estudiante'", [body.estudianteId]);
    if (!estudiante) throw httpError(400, "El estudiante indicado no es válido");
    const estado = await calcularSolvencia(body.estudianteId, body.semestreId);

    let procedimiento = null;
    if (body.procedimientoId) {
      procedimiento = await one("SELECT id, nombre FROM procedimientos WHERE id = ?", [body.procedimientoId]);
    }

    let lineas = Array.isArray(body.lineas) ? body.lineas : null;
    if (!lineas && procedimiento) {
      const materiales = await query(
        `SELECT pm.material_id AS materialId, pm.nombre_original AS insumo,
                CAST(pm.cantidad AS DECIMAL(12,3)) AS cantidad, pm.unidad, pm.orden
         FROM procedimiento_materiales pm
         WHERE pm.procedimiento_id = ?
         ORDER BY pm.orden ASC`,
        [procedimiento.id]
      );
      lineas = materiales.map((material, indice) => ({
        hito: body.hito || "Hito 1",
        tratamiento: body.tratamiento || procedimiento.nombre,
        insumo: material.insumo,
        materialId: material.materialId,
        cantidad: Number(material.cantidad) || 1,
        unidad: material.unidad,
        esExtra: false,
        orden: indice + 1,
      }));
    }
    if (!lineas) lineas = [];

    const hojaId = await transaction(async (connection) => {
      const [result] = await connection.query(
        `INSERT INTO hojas_control
          (docente_id, estudiante_id, asignatura_id, semestre_id, procedimiento_id, gestion, solvencia, estado)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'borrador')`,
        [
          toInt(body.docenteId),
          toInt(body.estudianteId),
          toInt(body.asignaturaId),
          toInt(body.semestreId),
          toInt(body.procedimientoId),
          body.gestion || "II-2026",
          estado.solvente ? "solvente" : "no_solvente",
        ]
      );
      const hojaId = result.insertId;
      let orden = 0;
      for (const linea of lineas) {
        orden += 1;
        if (!linea.insumo && !linea.materialId) continue;
        await connection.query(
          `INSERT INTO hoja_control_lineas
            (hoja_id, hito, tratamiento, insumo, material_id, cantidad, unidad, es_extra, orden)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            hojaId,
            linea.hito || body.hito || "Hito 1",
            linea.tratamiento || body.tratamiento || "Tratamiento",
            linea.insumo,
            toInt(linea.materialId),
            toNumber(linea.cantidad, 1),
            linea.unidad || null,
            linea.esExtra ? 1 : 0,
            linea.orden || orden,
          ]
        );
      }
      return hojaId;
    });

    res.status(201).json(await getHoja(hojaId));
  })
);

router.post(
  "/hoja-control/:id/lineas",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const hoja = await one("SELECT id FROM hojas_control WHERE id = ?", [req.params.id]);
    if (!hoja) throw httpError(404, "Hoja de control no encontrada");
    const maxOrden = await one(
      "SELECT COALESCE(MAX(orden), 0) + 1 AS orden FROM hoja_control_lineas WHERE hoja_id = ?",
      [req.params.id]
    );
    let insumo = body.insumo || null;
    let unidad = body.unidad || null;
    if (body.materialId) {
      const material = await one("SELECT nombre, unidad FROM materiales WHERE id = ?", [body.materialId]);
      if (!material) throw httpError(400, "Material no encontrado");
      insumo = material.nombre;
      unidad = unidad || material.unidad;
    }
    if (!insumo) throw httpError(400, "Debe indicar un insumo o material");
    const result = await query(
      `INSERT INTO hoja_control_lineas
        (hoja_id, hito, tratamiento, insumo, material_id, cantidad, unidad, es_extra, orden)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.params.id,
        body.hito || "Hito 1",
        body.tratamiento || "Tratamiento",
        insumo,
        toInt(body.materialId),
        toNumber(body.cantidad, 1),
        unidad,
        body.esExtra === false ? 0 : 1,
        maxOrden.orden,
      ]
    );
    res.status(201).json(await one(`${LINEA_SELECT} WHERE l.id = ?`, [result.insertId]));
  })
);

router.patch(
  "/hoja-control/:id/lineas/:lineaId",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const linea = await one(
      "SELECT id, autorizado, despachado FROM hoja_control_lineas WHERE id = ? AND hoja_id = ?",
      [req.params.lineaId, req.params.id]
    );
    if (!linea) throw httpError(404, "Línea no encontrada");
    if (linea.despachado) throw httpError(409, "No se puede editar una línea ya despachada");
    const fields = [];
    const params = [];
    const assign = (column, value) => {
      fields.push(`${column} = ?`);
      params.push(value);
    };
    if (body.hito !== undefined) assign("hito", body.hito);
    if (body.tratamiento !== undefined) assign("tratamiento", body.tratamiento);
    if (body.insumo !== undefined) assign("insumo", body.insumo);
    if (body.cantidad !== undefined) assign("cantidad", toNumber(body.cantidad, 1));
    if (body.unidad !== undefined) assign("unidad", body.unidad);
    if (body.materialId !== undefined) {
      assign("material_id", toInt(body.materialId));
      if (body.materialId) {
        const material = await one("SELECT nombre, unidad FROM materiales WHERE id = ?", [body.materialId]);
        if (!material) throw httpError(400, "Material no encontrado");
        if (body.insumo === undefined) assign("insumo", material.nombre);
        if (body.unidad === undefined) assign("unidad", material.unidad);
      }
    }
    if (fields.length) {
      params.push(req.params.lineaId, req.params.id);
      await query(
        `UPDATE hoja_control_lineas SET ${fields.join(", ")} WHERE id = ? AND hoja_id = ?`,
        params
      );
    }
    res.json(await one(`${LINEA_SELECT} WHERE l.id = ?`, [req.params.lineaId]));
  })
);

router.patch(
  "/hoja-control/:id/lineas/:lineaId/autorizar",
  asyncHandler(async (req, res) => {
    const hoja = await one(
      "SELECT id, estudiante_id AS estudianteId, semestre_id AS semestreId FROM hojas_control WHERE id = ?",
      [req.params.id]
    );
    if (!hoja) throw httpError(404, "Hoja de control no encontrada");
    const linea = await one(
      "SELECT id, autorizado FROM hoja_control_lineas WHERE id = ? AND hoja_id = ?",
      [req.params.lineaId, req.params.id]
    );
    if (!linea) throw httpError(404, "Línea no encontrada");

    const estado = await calcularSolvencia(hoja.estudianteId, hoja.semestreId);
    if (!estado.solvente) {
      throw httpError(403, "El estudiante no está solvente: el comprobante debe estar aprobado para autorizar insumos");
    }
    await query(
      `UPDATE hoja_control_lineas SET autorizado = 1, fecha_autorizacion = CURDATE()
       WHERE id = ? AND hoja_id = ?`,
      [req.params.lineaId, req.params.id]
    );
    const pendientes = await one(
      "SELECT COUNT(*) AS total FROM hoja_control_lineas WHERE hoja_id = ? AND autorizado = 0",
      [req.params.id]
    );
    if (Number(pendientes.total) === 0) {
      await query("UPDATE hojas_control SET estado = 'autorizada' WHERE id = ?", [req.params.id]);
    }
    await query("UPDATE hojas_control SET solvencia = 'solvente' WHERE id = ?", [req.params.id]);
    res.json(await getHoja(req.params.id));
  })
);

router.patch(
  "/hoja-control/:id/lineas/:lineaId/despachar",
  asyncHandler(async (req, res) => {
    const hoja = await one(
      `SELECT id, docente_id AS docenteId, estudiante_id AS estudianteId,
              procedimiento_id AS procedimientoId, semestre_id AS semestreId, gestion
       FROM hojas_control WHERE id = ?`,
      [req.params.id]
    );
    if (!hoja) throw httpError(404, "Hoja de control no encontrada");
    const linea = await one(
      `SELECT id, material_id AS materialId, cantidad, autorizado, despachado, insumo
       FROM hoja_control_lineas WHERE id = ? AND hoja_id = ?`,
      [req.params.lineaId, req.params.id]
    );
    if (!linea) throw httpError(404, "Línea no encontrada");
    if (!linea.autorizado) throw httpError(409, "La línea debe estar autorizada antes de despachar");
    if (linea.despachado) return res.json(await getHoja(req.params.id));

    const usuario = req.body && req.body.usuario ? String(req.body.usuario) : "Docente";
    await transaction(async (connection) => {
      if (linea.materialId) {
        const [materiales] = await connection.query(
          "SELECT id, nombre, stock, precio FROM materiales WHERE id = ? FOR UPDATE",
          [linea.materialId]
        );
        const material = materiales[0];
        if (!material) throw httpError(404, "Material no encontrado");
        const cantidad = Number(linea.cantidad) || 0;
        const precio = Number(material.precio) || 0;
        const hitoNumero = Number.isFinite(Number(linea.hito)) ? Number(linea.hito) : null;
        await connection.query("UPDATE materiales SET stock = GREATEST(0, stock - ?) WHERE id = ?", [
          cantidad,
          linea.materialId,
        ]);
        await connection.query(
          `INSERT INTO movimientos_materiales
            (material_id, tipo, cantidad, motivo, usuario, responsable, destino,
             docente_id, estudiante_id, procedimiento_id, hito_numero,
             costo_unitario, costo_total, fecha)
           VALUES (?, 'SALIDA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            linea.materialId,
            cantidad,
            `Despacho hoja de control #${req.params.id}`,
            usuario,
            usuario,
            `Clínica Odontológica · Hoja #${req.params.id}`,
            hoja.docenteId || null,
            hoja.estudianteId || null,
            hoja.procedimientoId || null,
            hitoNumero,
            precio,
            Math.round(precio * cantidad * 100) / 100,
          ]
        );
      }
      await connection.query(
        `UPDATE hoja_control_lineas SET despachado = 1, fecha_despacho = NOW()
         WHERE id = ? AND hoja_id = ?`,
        [req.params.lineaId, req.params.id]
      );
    });

    const pendientes = await one(
      "SELECT COUNT(*) AS total FROM hoja_control_lineas WHERE hoja_id = ? AND despachado = 0",
      [req.params.id]
    );
    if (Number(pendientes.total) === 0) {
      await query("UPDATE hojas_control SET estado = 'despachada' WHERE id = ?", [req.params.id]);
    }
    res.json(await getHoja(req.params.id));
  })
);

router.delete(
  "/hoja-control/:id/lineas/:lineaId",
  asyncHandler(async (req, res) => {
    const linea = await one(
      "SELECT id, despachado FROM hoja_control_lineas WHERE id = ? AND hoja_id = ?",
      [req.params.lineaId, req.params.id]
    );
    if (!linea) throw httpError(404, "Línea no encontrada");
    if (linea.despachado) throw httpError(409, "No se puede eliminar una línea despachada");
    await query("DELETE FROM hoja_control_lineas WHERE id = ? AND hoja_id = ?", [
      req.params.lineaId,
      req.params.id,
    ]);
    res.status(204).end();
  })
);

router.delete(
  "/hoja-control/:id",
  asyncHandler(async (req, res) => {
    const result = await query("DELETE FROM hojas_control WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) throw httpError(404, "Hoja de control no encontrada");
    res.status(204).end();
  })
);

module.exports = router;
