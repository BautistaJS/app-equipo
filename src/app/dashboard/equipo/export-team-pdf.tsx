"use client";

import { jsPDF } from "jspdf";
import type { TeamMonthReportRow } from "@/lib/database.types";
import { fmtMoney, monthLabel } from "@/lib/utils";

export function exportTeamMonthPdf(mes: string, rows: TeamMonthReportRow[]) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const marginX = 48;
  let y = 56;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("NEXT LEVEL", marginX, y);
  doc.setFontSize(12);
  doc.setFont("helvetica", "normal");
  doc.text(`Reporte del equipo — ${monthLabel(mes)}`, marginX, (y += 20));

  doc.setDrawColor(210);
  doc.line(marginX, (y += 12), 548, y);

  const totalClientes = rows.reduce((s, r) => s + r.clientes_nuevos, 0);
  const totalComision = rows.reduce((s, r) => s + r.comision, 0);
  const totalIngreso = rows.reduce((s, r) => s + r.ingreso_ars, 0);

  y += 30;
  const kpis: [string, string][] = [
    ["Clientes nuevos", String(totalClientes)],
    ["Comisión del equipo", "US$" + fmtMoney(totalComision)],
    ["Ingreso del equipo", "$" + fmtMoney(totalIngreso)],
  ];
  const kpiW = (548 - marginX) / 3;
  kpis.forEach(([label, value], i) => {
    const x = marginX + i * kpiW;
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text(label.toUpperCase(), x, y);
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(20);
    doc.text(value, x, y + 18);
    doc.setFont("helvetica", "normal");
  });

  y += 44;
  doc.setDrawColor(230);
  doc.line(marginX, y, 548, y);

  y += 26;
  doc.setFontSize(9);
  doc.setTextColor(120);
  const cols = ["Integrante", "Clientes nuevos", "Comisión", "Ingreso"];
  const colX = [marginX, marginX + 220, marginX + 330, marginX + 430];
  cols.forEach((c, i) => doc.text(c, colX[i], y));
  y += 8;
  doc.setDrawColor(230);
  doc.line(marginX, y, 548, y);

  doc.setFontSize(10);
  doc.setTextColor(30);
  rows
    .slice()
    .sort((a, b) => b.comision - a.comision)
    .forEach((r) => {
      y += 20;
      if (y > 780) {
        doc.addPage();
        y = 56;
      }
      doc.text(r.nombre, colX[0], y);
      doc.text(String(r.clientes_nuevos), colX[1], y);
      doc.text("US$" + fmtMoney(r.comision), colX[2], y);
      doc.text("$" + fmtMoney(r.ingreso_ars), colX[3], y);
    });

  doc.setFontSize(8.5);
  doc.setTextColor(150);
  doc.text(`Generado el ${new Date().toLocaleDateString("es-AR")}`, marginX, 812);

  doc.save(`reporte-equipo-${mes}.pdf`);
}
