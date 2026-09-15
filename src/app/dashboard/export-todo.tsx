"use client";

import * as XLSX from "xlsx";
import type { Cliente, Finanza, Ingreso } from "@/lib/database.types";
import { monthLabel } from "@/lib/utils";

export default function ExportTodo({
  clientes,
  finanzas,
  ingresos,
}: {
  clientes: Cliente[];
  finanzas: Finanza[];
  ingresos: Ingreso[];
}) {
  function handleExport() {
    const wb = XLSX.utils.book_new();

    const calificados = clientes
      .filter((c) => c.calificado)
      .map((c) => ({
        Nombre: c.nombre,
        Teléfono: c.telefono ?? "",
        Fecha: c.fecha ?? "",
        Fondeo: c.fondeo ?? "",
        Cuenta: c.cuenta ?? "",
        Comisión: c.comision ?? "",
        "Mes de calificación": c.mes_calificacion ? monthLabel(c.mes_calificacion) : "",
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(calificados), "Clientes calificados");

    const sinCalificar = clientes
      .filter((c) => !c.calificado)
      .map((c) => ({
        Nombre: c.nombre,
        Teléfono: c.telefono ?? "",
        Fecha: c.fecha ?? "",
        Fondeo: c.fondeo ?? "",
        Cuenta: c.cuenta ?? "",
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sinCalificar), "Clientes sin calificar");

    const movimientos = finanzas.map((f) => ({
      Fecha: f.fecha ?? "",
      Tipo: f.tipo,
      Categoría: f.categoria ?? "",
      Descripción: f.descripcion,
      Monto: f.monto,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(movimientos), "Finanzas");

    const spread = ingresos
      .filter((i) => i.tipo === "spread")
      .map((i) => ({
        Fecha: i.fecha,
        Moneda: i.moneda,
        "Monto original": i.monto_original,
        "Monto en ARS": i.monto_ars,
        "% de ahorro": i.ahorro_pct ?? "",
        Ahorro: i.ahorro_monto ?? "",
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(spread), "Ingresos Spread");

    const cpa = ingresos
      .filter((i) => i.tipo === "cpa")
      .map((i) => ({
        Mes: i.mes,
        Moneda: i.moneda,
        "Monto original": i.monto_original,
        "Monto en ARS": i.monto_ars,
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cpa), "Ingresos CPA");

    const fecha = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `cartera-equipo-${fecha}.xlsx`);
  }

  return (
    <button type="button" onClick={handleExport} className="btn-ghost">
      Exportar a Excel
    </button>
  );
}
