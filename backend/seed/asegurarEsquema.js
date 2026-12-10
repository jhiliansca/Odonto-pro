"use strict";

require("../loadEnv");
const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");

const SCHEMA_PATH = path.join(__dirname, "..", "mysql", "odontopro_schema.sql");

const COLUMNAS_POR_TABLA = {
  usuarios: [
    ["direccion", "VARCHAR(200) DEFAULT NULL"],
    ["fecha_nacimiento", "DATE DEFAULT NULL"],
    ["genero", "ENUM('femenino','masculino','otro','prefiero_no_decir') DEFAULT NULL"],
    ["titulo_academico", "VARCHAR(150) DEFAULT NULL"],
    ["departamento", "VARCHAR(120) DEFAULT NULL"],
    ["horario_atencion", "VARCHAR(150) DEFAULT NULL"],
    ["biografia", "TEXT DEFAULT NULL"],
    ["tipo_semestre", "VARCHAR(60) DEFAULT NULL"],
    ["carrera", "VARCHAR(150) DEFAULT NULL"],
    ["grupo", "VARCHAR(40) DEFAULT NULL"],
    ["turno", "VARCHAR(40) DEFAULT NULL"],
    ["observaciones", "TEXT DEFAULT NULL"],
    ["codigo", "VARCHAR(30) DEFAULT NULL"],
  ],
  materiales: [
    ["requiere_caducidad", "TINYINT(1) NOT NULL DEFAULT 0"],
    ["dias_alerta_caducidad", "INT NOT NULL DEFAULT 30"],
    ["ubicacion", "VARCHAR(120) DEFAULT NULL"],
  ],
  movimientos_materiales: [
    ["responsable", "VARCHAR(120) DEFAULT NULL"],
    ["destino", "VARCHAR(180) DEFAULT NULL"],
    ["docente_id", "INT DEFAULT NULL"],
    ["estudiante_id", "INT DEFAULT NULL"],
    ["procedimiento_id", "INT DEFAULT NULL"],
    ["hito_numero", "INT DEFAULT NULL"],
    ["proveedor_id", "INT DEFAULT NULL"],
    ["lote_id", "BIGINT DEFAULT NULL"],
    ["codigo_lote", "VARCHAR(80) DEFAULT NULL"],
    ["costo_unitario", "DECIMAL(10,2) NOT NULL DEFAULT 0.00"],
    ["costo_total", "DECIMAL(10,2) NOT NULL DEFAULT 0.00"],
  ],
  solicitudes_insumos: [
    ["estudiante_id", "INT DEFAULT NULL"],
  ],
  cursos: [
    ["semestre_id", "INT DEFAULT NULL"],
  ],
  hitos: [
    ["duracion", "VARCHAR(40) DEFAULT NULL"],
    ["tipo", "ENUM('induccion','evaluacion') NOT NULL DEFAULT 'evaluacion'"],
    ["nota_continua_max", "DECIMAL(5,2) NOT NULL DEFAULT 15.00"],
    ["nota_procesual_max", "DECIMAL(5,2) NOT NULL DEFAULT 10.00"],
  ],
};

const CLAVES_FORANEAS_MOVIMIENTOS = [
  ["fk_movmat_docente", "docente_id", "usuarios"],
  ["fk_movmat_estudiante", "estudiante_id", "usuarios"],
  ["fk_movmat_procedimiento", "procedimiento_id", "procedimientos"],
  ["fk_movmat_proveedor", "proveedor_id", "proveedores"],
  ["fk_movmat_lote", "lote_id", "lotes_materiales"],
];

async function existeTabla(conexion, tabla) {
  const [filas] = await conexion.query(
    `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tabla]
  );
  return filas.length > 0;
}

async function asegurarColumnas(conexion, tabla, columnas) {
  if (!(await existeTabla(conexion, tabla))) return;
  const [columnasExistentes] = await conexion.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tabla]
  );
  const existentes = new Set(columnasExistentes.map((columna) => columna.COLUMN_NAME));
  for (const [nombre, definicion] of columnas) {
    if (!existentes.has(nombre)) {
      await conexion.query(`ALTER TABLE \`${tabla}\` ADD COLUMN \`${nombre}\` ${definicion}`);
    }
  }
}

async function asegurarClavesForaneasMovimientos(conexion) {
  if (!(await existeTabla(conexion, "movimientos_materiales"))) return;
  const [filas] = await conexion.query(
    `SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'movimientos_materiales'
        AND CONSTRAINT_TYPE = 'FOREIGN KEY'`
  );
  const existentes = new Set(filas.map((fila) => fila.CONSTRAINT_NAME));
  for (const [nombre, columna, referencia] of CLAVES_FORANEAS_MOVIMIENTOS) {
    if (existentes.has(nombre)) continue;
    if (!(await existeTabla(conexion, referencia))) continue;
    await conexion.query(
      `ALTER TABLE \`movimientos_materiales\` ADD CONSTRAINT \`${nombre}\`
        FOREIGN KEY (\`${columna}\`) REFERENCES \`${referencia}\` (\`id\`)
        ON DELETE SET NULL ON UPDATE CASCADE`
    );
  }
}

async function asegurarRolUsuarios(conexion) {
  const [columnas] = await conexion.query(
    `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios' AND COLUMN_NAME = 'rol'`
  );
  const tipo = columnas[0] ? String(columnas[0].COLUMN_TYPE) : '';
  if (tipo.includes("'cajero'")) {
    await conexion.query("UPDATE usuarios SET rol = 'recepcionista' WHERE rol = 'cajero'");
    await conexion.query(
      "ALTER TABLE `usuarios` MODIFY COLUMN `rol` ENUM('administrador','docente','estudiante','recepcionista','inventario','proveedor') NOT NULL"
    );
  }
}

async function asegurarEsquema() {
  const conexion = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    charset: "utf8mb4",
    multipleStatements: true,
  });

  try {
    const nombreBase = process.env.DB_NAME || "OdontoproDB";
    await conexion.query(`CREATE DATABASE IF NOT EXISTS \`${nombreBase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
    await conexion.query(`USE \`${nombreBase}\``);
    for (const [tabla, columnas] of Object.entries(COLUMNAS_POR_TABLA)) {
      await asegurarColumnas(conexion, tabla, columnas);
    }
    await asegurarClavesForaneasMovimientos(conexion);
    await asegurarRolUsuarios(conexion);
    await conexion.query(fs.readFileSync(SCHEMA_PATH, "utf8"));
    for (const [tabla, columnas] of Object.entries(COLUMNAS_POR_TABLA)) {
      await asegurarColumnas(conexion, tabla, columnas);
    }
    await asegurarClavesForaneasMovimientos(conexion);
    await asegurarRolUsuarios(conexion);
    await conexion.query(`CREATE TABLE IF NOT EXISTS reportes (
      id BIGINT NOT NULL AUTO_INCREMENT, tipo VARCHAR(60) NOT NULL, modulo VARCHAR(60) NOT NULL, titulo VARCHAR(200) NOT NULL,
      descripcion TEXT DEFAULT NULL, parametros JSON DEFAULT NULL, datos JSON DEFAULT NULL, generado_por VARCHAR(150) DEFAULT NULL,
      generado_por_id INT DEFAULT NULL, formato VARCHAR(20) NOT NULL DEFAULT 'PDF', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id), KEY idx_reportes_modulo(modulo), KEY idx_reportes_fecha(created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    return true;
  } finally {
    await conexion.end();
  }
}

if (require.main === module) {
  asegurarEsquema()
    .then(() => console.log("✅ Esquema de OdontoproDB asegurado"))
    .catch((error) => {
      console.error("❌ No se pudo asegurar OdontoproDB:", error.message);
      process.exitCode = 1;
    });
}

module.exports = asegurarEsquema;
