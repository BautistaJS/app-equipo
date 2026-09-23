"use client";

import { jsPDF } from "jspdf";
import type { TeamMonthReportRow } from "@/lib/database.types";
import { fmtMoney, monthLabel } from "@/lib/utils";

export function exportTeamMonthPdf(mes: string, rows: TeamMonthReportRow[]) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const marginX = 48;
  const ACCENT: [number, number, number] = [124, 92, 196]; // --accent de theme-equipo
  const ACCENT_SOFT: [number, number, number] = [235, 230, 248];
  let y = 56;

  doc.setFillColor(...ACCENT);
  doc.rect(0, 0, 595, 92, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text("NEXT LEVEL", marginX, y);
  doc.setFontSize(12);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(255, 255, 255);
  doc.text(`Reporte del equipo — ${monthLabel(mes)}`, marginX, (y += 20));

  y = 130;
  const totalClientes = rows.reduce((s, r) => s + r.clientes_nuevos, 0);
  const totalComision = rows.reduce((s, r) => s + r.comision, 0);
  const totalIngreso = rows.reduce((s, r) => s + r.ingreso_ars, 0);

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
    doc.setTextColor(...ACCENT);
    doc.text(value, x, y + 18);
    doc.setFont("helvetica", "normal");
  });

  y += 44;
  doc.setDrawColor(230);
  doc.line(marginX, y, 548, y);

  y += 22;
  doc.setFillColor(...ACCENT_SOFT);
  doc.rect(marginX, y - 14, 500, 22, "F");
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...ACCENT);
  const cols = ["Integrante", "Clientes nuevos", "Comisión", "Ingreso"];
  const colX = [marginX, marginX + 220, marginX + 330, marginX + 430];
  cols.forEach((c, i) => doc.text(c, colX[i] + 6, y));
  doc.setFont("helvetica", "normal");
  y += 8;

  doc.setFontSize(10);
  doc.setTextColor(30);
  rows
    .slice()
    .sort((a, b) => b.comision - a.comision)
    .forEach((r, i) => {
      y += 20;
      if (y > 780) {
        doc.addPage();
        y = 56;
      }
      if (i % 2 === 1) {
        doc.setFillColor(248, 248, 246);
        doc.rect(marginX, y - 14, 500, 20, "F");
      }
      doc.setTextColor(30);
      doc.text(r.nombre, colX[0] + 6, y);
      doc.text(String(r.clientes_nuevos), colX[1] + 6, y);
      doc.text("US$" + fmtMoney(r.comision), colX[2] + 6, y);
      doc.text("$" + fmtMoney(r.ingreso_ars), colX[3] + 6, y);
    });

  doc.setFontSize(8.5);
  doc.setTextColor(150);
  doc.text(`Generado el ${new Date().toLocaleDateString("es-AR")}`, marginX, 812);

  doc.save(`reporte-equipo-${mes}.pdf`);
}
