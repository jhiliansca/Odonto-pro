"use strict";

const express = require("express");
const { query, one } = require("../db");
const { asyncHandler, toInt } = require("../utils");

const router = express.Router();

router.get(
  "/panel/admin",
  asyncHandler(async (_req, res) => {
    const [inventario, solicitudes, comprobantes, usuarios, citas, pagos, actividad, hojas] = await Promise.all([
      one(`SELECT
             (SELECT COUNT(*) FROM materiales WHERE activo = 1) AS materiales,
             (SELECT COUNT(*) FROM materiales WHERE activo = 1 AND stock <= 0) AS agotados,
             (SELECT COUNT(*) FROM materiales WHERE stock_minimo > 0 AND stock < stock_minimo) AS stockBajo,
             (SELECT COALESCE(SUM(stock * precio), 0) FROM materiales) AS valorTotal,
             (SELECT COUNT(*) FROM lotes_materiales WHERE estado = 'activo' AND fecha_vencimiento BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)) AS lotesPorVencer,
             (SELECT COUNT(*) FROM lotes_materiales WHERE estado = 'activo' AND fecha_vencimiento < CURDATE()) AS lotesVencidos`),
      one(`SELECT
             (SELECT COUNT(*) FROM insumos_solicitudes WHERE estado = 'pendiente') AS pendientes,
             (SELECT COUNT(*) FROM insumos_solicitudes) AS total`),
      one(`SELECT
             (SELECT COUNT(*) FROM comprobantes WHERE estado = 'pendiente') AS pendientes,
             (SELECT COUNT(*) FROM comprobantes WHERE estado = 'aprobado') AS aprobados,
             (SELECT COUNT(*) FROM comprobantes WHERE estado = 'rechazado') AS rechazados,
             CAST((SELECT COALESCE(SUM(monto), 0) FROM comprobantes WHERE estado = 'aprobado') AS DECIMAL(10,2)) AS montoAprobado`),
      one(`SELECT
             COUNT(*) AS total,
             SUM(rol = 'administrador') AS administradores,
             SUM(rol = 'docente') AS docentes,
             SUM(rol = 'estudiante') AS estudiantes,
             SUM(estado = 'activo') AS activos
           FROM usuarios`),
      one(`SELECT
             (SELECT COUNT(*) FROM citas) AS total,
             (SELECT COUNT(*) FROM citas WHERE estado = 'pendiente') AS pendientes,
             (SELECT COUNT(*) FROM citas WHERE fecha = CURDATE()) AS hoy`),
      one(`SELECT
             (SELECT COUNT(*) FROM pagos WHERE estado = 'pendiente') AS pendientes,
             CAST((SELECT COALESCE(SUM(monto), 0) FROM pagos WHERE estado = 'verificado') AS DECIMAL(10,2)) AS verificado`),
      query(`SELECT id, usuario, accion, icono, DATE_FORMAT(fecha, '%d/%m/%Y %H:%i') AS fecha
             FROM actividad ORDER BY fecha DESC, id DESC LIMIT 10`),
      one(`SELECT
             (SELECT COUNT(*) FROM hojas_control) AS total,
             (SELECT COUNT(*) FROM hojas_control WHERE estado = 'borrador') AS borradores,
             (SELECT COUNT(*) FROM hojas_control WHERE estado = 'autorizada') AS autorizadas,
             (SELECT COUNT(*) FROM hojas_control WHERE estado = 'despachada') AS despachadas`),
    ]);

    res.json({
      inventario,
      solicitudes,
      comprobantes,
      usuarios,
      citas,
      pagos,
      hojas,
      actividad,
    });
  })
);

router.get(
  "/panel/docente/:docenteId",
  asyncHandler(async (req, res) => {
    const docenteId = toInt(req.params.docenteId);
    const [hojas, comprobantes, estudiantes] = await Promise.all([
      one(
        `SELECT
           COUNT(*) AS total,
           SUM(estado = 'borrador') AS borradores,
           SUM(estado = 'autorizada') AS autorizadas,
           SUM(estado = 'despachada') AS despachadas
         FROM hojas_control WHERE docente_id = ?`,
        [docenteId]
      ),
      one(
        `SELECT
           (SELECT COUNT(*) FROM comprobantes WHERE estado = 'pendiente') AS pendientes,
           (SELECT COUNT(*) FROM comprobantes WHERE estado = 'aprobado') AS aprobados
         FROM DUAL`
      ),
      one(
        `SELECT COUNT(*) AS total FROM usuarios WHERE rol = 'estudiante' AND estado = 'activo'`
      ),
    ]);
    res.json({ hojas, comprobantes, estudiantes });
  })
);

module.exports = router;
