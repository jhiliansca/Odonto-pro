"use strict";

const express = require("express");
const { query, one } = require("../db");
const { asyncHandler, httpError, requireFields, toInt, toNumber } = require("../utils");

const router = express.Router();

const HITO_SELECT = `
  SELECT h.id, h.semestre_id AS semestreId, s.etiqueta AS semestre, h.numero, h.etiqueta,
         CAST(h.monto AS DECIMAL(10,2)) AS monto,
         DATE_FORMAT(h.fecha_limite, '%d/%m/%Y') AS fechaLimite,
         h.fecha_limite AS fechaLimiteISO,
         h.duracion, h.tipo,
         CAST(h.nota_continua_max AS DECIMAL(5,2)) AS notaContinuaMax,
         CAST(h.nota_procesual_max AS DECIMAL(5,2)) AS notaProcesualMax,
         h.activo
  FROM hitos h
  JOIN semestres s ON s.id = h.semestre_id
`;

const COMPROBANTE_SELECT = `
  SELECT
    c.id,
    c.estudiante_id AS estudianteId,
    TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellido, ''))) AS estudiante,
    u.codigo AS codigo,
    c.semestre_id AS semestreId,
    s.etiqueta AS semestre,
    c.hito_id AS hitoId,
    h.etiqueta AS hito,
    h.numero AS hitoNumero,
    c.asignatura_id AS asignaturaId,
    a.nombre AS asignatura,
    c.docente_id AS docenteId,
    TRIM(CONCAT(COALESCE(d.nombre, ''), ' ', COALESCE(d.apellido, ''))) AS docente,
    c.alcance,
    CAST(c.monto AS DECIMAL(10,2)) AS monto,
    c.imagen,
    c.estado,
    c.observaciones,
    c.revisado_por AS revisadoPor,
    DATE_FORMAT(c.revisado_en, '%d/%m/%Y %H:%i') AS revisadoEn,
    DATE_FORMAT(c.created_at, '%d/%m/%Y %H:%i') AS fecha,
    c.created_at AS fechaISO
  FROM comprobantes c
  JOIN usuarios u ON u.id = c.estudiante_id
  LEFT JOIN semestres s ON s.id = c.semestre_id
  LEFT JOIN hitos h ON h.id = c.hito_id
  LEFT JOIN asignaturas a ON a.id = c.asignatura_id
  LEFT JOIN usuarios d ON d.id = c.docente_id
`;

async function calcularSolvencia(estudianteId, semestreId, hitoId = null) {
  const condiciones = ["c.estudiante_id = ?", "c.estado = 'aprobado'"];
  const params = [toInt(estudianteId)];
  if (semestreId) {
    condiciones.push("c.semestre_id = ?");
    params.push(toInt(semestreId));
  }
  const aprobados = await query(
    `SELECT c.id, c.alcance, c.hito_id AS hitoId FROM comprobantes c WHERE ${condiciones.join(" AND ")}`,
    params
  );

  const semestreCompleto = aprobados.some((fila) => fila.alcance === "semestre");
  let hitos = [];
  if (semestreId) {
    hitos = await query(
      `SELECT id, numero, etiqueta FROM hitos WHERE semestre_id = ? AND activo = 1 ORDER BY numero ASC`,
      [toInt(semestreId)]
    );
  }
  const aprobadosHitos = new Set(aprobados.filter((fila) => fila.alcance === "hito").map((fila) => fila.hitoId));
  const detalleHitos = hitos.map((hito) => ({
    hitoId: hito.id,
    numero: hito.numero,
    etiqueta: hito.etiqueta,
    aprobado: semestreCompleto || aprobadosHitos.has(hito.id),
  }));

  let solvente;
  if (hitoId) {
    solvente = semestreCompleto || aprobadosHitos.has(toInt(hitoId));
  } else if (hitos.length) {
    solvente = semestreCompleto || detalleHitos.every((hito) => hito.aprobado);
  } else {
    solvente = aprobados.length > 0;
  }

  return {
    solvente,
    semestreCompleto,
    aprobados: aprobados.length,
    hitos: detalleHitos,
  };
}

function mapComprobante(row) {
  return {
    ...row,
    aprobado: row.estado === "aprobado",
    pendiente: row.estado === "pendiente",
    rechazado: row.estado === "rechazado",
  };
}

router.get(
  "/solvencia/hitos",
  asyncHandler(async (req, res) => {
    const params = [];
    let where = "";
    if (req.query.semestreId) {
      where = "WHERE h.semestre_id = ?";
      params.push(toInt(req.query.semestreId));
    }
    res.json(
      await query(
        `${HITO_SELECT} ${where} ORDER BY s.numero ASC, h.numero ASC`,
        params
      )
    );
  })
);

router.post(
  "/solvencia/hitos",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    requireFields(body, ["semestreId", "etiqueta"]);
    const semestreId = toInt(body.semestreId);
    let numero = toInt(body.numero);
    if (!numero) {
      const siguiente = await one(
        "SELECT COALESCE(MAX(numero), 0) + 1 AS numero FROM hitos WHERE semestre_id = ?",
        [semestreId]
      );
      numero = Number(siguiente.numero) || 1;
    }
    const result = await query(
      `INSERT INTO hitos
        (semestre_id, numero, etiqueta, monto, fecha_limite, duracion, tipo, nota_continua_max, nota_procesual_max, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        semestreId,
        numero,
        body.etiqueta,
        toNumber(body.monto, 0),
        body.fechaLimite || null,
        body.duracion || null,
        body.tipo === "induccion" ? "induccion" : "evaluacion",
        toNumber(body.notaContinuaMax, 15),
        toNumber(body.notaProcesualMax, 10),
        body.activo === 0 || body.activo === false ? 0 : 1,
      ]
    );
    res.status(201).json(await one(`${HITO_SELECT} WHERE h.id = ?`, [result.insertId]));
  })
);

router.patch(
  "/solvencia/hitos/:id",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const campos = [];
    const params = [];
    const asignar = (columna, valor) => {
      campos.push(`${columna} = ?`);
      params.push(valor);
    };
    if (body.semestreId !== undefined) asignar("semestre_id", toInt(body.semestreId));
    if (body.numero !== undefined) asignar("numero", toInt(body.numero));
    if (body.etiqueta !== undefined) asignar("etiqueta", body.etiqueta);
    if (body.monto !== undefined) asignar("monto", toNumber(body.monto, 0));
    if (body.fechaLimite !== undefined) asignar("fecha_limite", body.fechaLimite || null);
    if (body.duracion !== undefined) asignar("duracion", body.duracion || null);
    if (body.tipo !== undefined) asignar("tipo", body.tipo === "induccion" ? "induccion" : "evaluacion");
    if (body.notaContinuaMax !== undefined) asignar("nota_continua_max", toNumber(body.notaContinuaMax, 15));
    if (body.notaProcesualMax !== undefined) asignar("nota_procesual_max", toNumber(body.notaProcesualMax, 10));
    if (body.activo !== undefined) asignar("activo", body.activo ? 1 : 0);
    if (campos.length) {
      params.push(req.params.id);
      const result = await query(`UPDATE hitos SET ${campos.join(", ")} WHERE id = ?`, params);
      if (!result.affectedRows) throw httpError(404, "Hito no encontrado");
    } else {
      const existe = await one("SELECT id FROM hitos WHERE id = ?", [req.params.id]);
      if (!existe) throw httpError(404, "Hito no encontrado");
    }
    res.json(await one(`${HITO_SELECT} WHERE h.id = ?`, [req.params.id]));
  })
);

router.delete(
  "/solvencia/hitos/:id",
  asyncHandler(async (req, res) => {
    const result = await query("DELETE FROM hitos WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) throw httpError(404, "Hito no encontrado");
    res.status(204).end();
  })
);

router.get(
  "/solvencia/comprobantes",
  asyncHandler(async (req, res) => {
    const conditions = [];
    const params = [];
    if (req.query.estudianteId) {
      conditions.push("c.estudiante_id = ?");
      params.push(toInt(req.query.estudianteId));
    }
    if (req.query.semestreId) {
      conditions.push("c.semestre_id = ?");
      params.push(toInt(req.query.semestreId));
    }
    if (req.query.hitoId) {
      conditions.push("c.hito_id = ?");
      params.push(toInt(req.query.hitoId));
    }
    if (req.query.estado) {
      conditions.push("c.estado = ?");
      params.push(req.query.estado);
    }
    if (req.query.docenteId) {
      conditions.push("c.docente_id = ?");
      params.push(toInt(req.query.docenteId));
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = await query(`${COMPROBANTE_SELECT} ${where} ORDER BY c.id DESC`, params);
    res.json(rows.map(mapComprobante));
  })
);

router.get(
  "/solvencia/comprobantes/:id",
  asyncHandler(async (req, res) => {
    const row = await one(`${COMPROBANTE_SELECT} WHERE c.id = ?`, [req.params.id]);
    if (!row) throw httpError(404, "Comprobante no encontrado");
    res.json(mapComprobante(row));
  })
);

router.get(
  "/solvencia/estado/:estudianteId",
  asyncHandler(async (req, res) => {
    const estudianteId = toInt(req.params.estudianteId);
    const semestreId = toInt(req.query.semestreId);
    const [estudiante, estado] = await Promise.all([
      one("SELECT id, codigo, semestre FROM usuarios WHERE id = ? AND rol = 'estudiante'", [estudianteId]),
      calcularSolvencia(estudianteId, semestreId, req.query.hitoId),
    ]);
    if (!estudiante) throw httpError(404, "Estudiante no encontrado");
    res.json({ ...estado, estudiante });
  })
);

router.get(
  "/solvencia/estudiantes",
  asyncHandler(async (req, res) => {
    const estudiantes = await query(
      `SELECT id, TRIM(CONCAT(nombre, ' ', COALESCE(apellido, ''))) AS nombre, codigo, semestre, email
       FROM usuarios WHERE rol = 'estudiante' AND estado = 'activo' ORDER BY nombre ASC`
    );
    const semestreId = toInt(req.query.semestreId);
    const resultado = [];
    for (const estudiante of estudiantes) {
      const estado = await calcularSolvencia(estudiante.id, semestreId);
      resultado.push({ ...estudiante, ...estado });
    }
    res.json(resultado);
  })
);

router.post(
  "/solvencia/comprobantes",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    requireFields(body, ["estudianteId", "imagen"]);
    const alcance = body.alcance === "semestre" ? "semestre" : "hito";
    if (alcance === "hito" && !body.hitoId) throw httpError(400, "Debe indicar el hito del comprobante");
    const result = await query(
      `INSERT INTO comprobantes
        (estudiante_id, semestre_id, hito_id, asignatura_id, docente_id, alcance, monto, imagen, estado, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ?)`,
      [
        toInt(body.estudianteId),
        toInt(body.semestreId),
        alcance === "hito" ? toInt(body.hitoId) : null,
        toInt(body.asignaturaId),
        toInt(body.docenteId),
        alcance,
        toNumber(body.monto, 0),
        body.imagen,
        body.observaciones || null,
      ]
    );
    const row = await one(`${COMPROBANTE_SELECT} WHERE c.id = ?`, [result.insertId]);
    res.status(201).json(mapComprobante(row));
  })
);

router.patch(
  "/solvencia/comprobantes/:id/estado",
  asyncHandler(async (req, res) => {
    const { estado, revisadoPor, observaciones } = req.body || {};
    if (!["aprobado", "rechazado", "pendiente"].includes(estado)) {
      throw httpError(400, "Estado de comprobante inválido");
    }
    const result = await query(
      `UPDATE comprobantes
       SET estado = ?, revisado_por = ?, revisado_en = NOW(), observaciones = COALESCE(?, observaciones)
       WHERE id = ?`,
      [estado, toInt(revisadoPor), observaciones || null, req.params.id]
    );
    if (!result.affectedRows) throw httpError(404, "Comprobante no encontrado");
    const row = await one(`${COMPROBANTE_SELECT} WHERE c.id = ?`, [req.params.id]);
    res.json(mapComprobante(row));
  })
);

router.delete(
  "/solvencia/comprobantes/:id",
  asyncHandler(async (req, res) => {
    const result = await query("DELETE FROM comprobantes WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) throw httpError(404, "Comprobante no encontrado");
    res.status(204).end();
  })
);

module.exports = router;
module.exports.calcularSolvencia = calcularSolvencia;
