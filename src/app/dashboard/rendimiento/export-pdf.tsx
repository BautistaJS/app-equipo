"use client";

import { jsPDF } from "jspdf";
import { fmtMoney, monthLabelShort } from "@/lib/utils";

type Fila = {
  mes: string;
  spread: number;
  cpa: number;
  gastos: number;
  ahorros: number;
};

export default function ExportPdf({
  year,
  filas,
  totalIngreso,
  totalGastos,
  totalAhorros,
  saldo,
}: {
  year: number;
  filas: Fila[];
  totalIngreso: number;
  totalGastos: number;
  totalAhorros: number;
  saldo: number;
}) {
  function handleExport() {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const marginX = 48;
    const ACCENT: [number, number, number] = [194, 112, 58]; // --accent de theme-rendimiento
    const ACCENT_SOFT: [number, number, number] = [246, 232, 222];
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
    doc.text(`Reporte de rendimiento — ${year}`, marginX, (y += 20));

    y = 130;
    const kpis: [string, string][] = [
      ["Ingreso total", "$" + fmtMoney(totalIngreso)],
      ["Gastos", "$" + fmtMoney(totalGastos)],
      ["Ahorro", "$" + fmtMoney(totalAhorros)],
      ["Saldo", "$" + fmtMoney(saldo)],
    ];
    const kpiW = (548 - marginX) / 4;
    kpis.forEach(([label, value], i) => {
      const x = marginX + i * kpiW;
      doc.setFontSize(9);
      doc.setTextColor(120);
      doc.text(label.toUpperCase(), x, y);
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      if (label === "Saldo") {
        if (saldo >= 0) doc.setTextColor(20, 130, 90);
        else doc.setTextColor(190, 50, 50);
      } else {
        doc.setTextColor(...ACCENT);
      }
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
    const cols = ["Mes", "Spread", "CPA", "Ingreso", "Gastos", "Ahorro"];
    const colX = [marginX, marginX + 70, marginX + 150, marginX + 230, marginX + 320, marginX + 410];
    cols.forEach((c, i) => doc.text(c, colX[i] + 6, y));
    doc.setFont("helvetica", "normal");
    y += 8;

    doc.setFontSize(10);
    doc.setTextColor(30);
    filas.forEach((f, i) => {
      y += 20;
      if (y > 780) {
        doc.addPage();
        y = 56;
      }
      if (i % 2 === 1) {
        doc.setFillColor(248, 248, 246);
        doc.rect(marginX, y - 14, 500, 20, "F");
      }
      const ingreso = f.spread + f.cpa;
      doc.setTextColor(30);
      doc.text(monthLabelShort(f.mes), colX[0] + 6, y);
      doc.text("$" + fmtMoney(f.spread), colX[1] + 6, y);
      doc.text("$" + fmtMoney(f.cpa), colX[2] + 6, y);
      doc.text("$" + fmtMoney(ingreso), colX[3] + 6, y);
      doc.text("$" + fmtMoney(f.gastos), colX[4] + 6, y);
      doc.text("$" + fmtMoney(f.ahorros), colX[5] + 6, y);
    });

    doc.setFontSize(8.5);
    doc.setTextColor(150);
    doc.text(`Generado el ${new Date().toLocaleDateString("es-AR")}`, marginX, 812);

    doc.save(`rendimiento-${year}.pdf`);
  }

  return (
    <button onClick={handleExport} className="btn-ghost">
      Exportar PDF
    </button>
  );
}
