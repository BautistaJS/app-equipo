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
    let y = 56;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("Cartera en Equipo", marginX, y);
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    doc.text(`Reporte de rendimiento — ${year}`, marginX, (y += 20));

    doc.setDrawColor(210);
    doc.line(marginX, (y += 12), 548, y);

    y += 30;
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
    const cols = ["Mes", "Spread", "CPA", "Ingreso", "Gastos", "Ahorro"];
    const colX = [marginX, marginX + 70, marginX + 150, marginX + 230, marginX + 320, marginX + 410];
    cols.forEach((c, i) => doc.text(c, colX[i], y));
    y += 8;
    doc.setDrawColor(230);
    doc.line(marginX, y, 548, y);

    doc.setFontSize(10);
    doc.setTextColor(30);
    filas.forEach((f) => {
      y += 20;
      if (y > 780) {
        doc.addPage();
        y = 56;
      }
      const ingreso = f.spread + f.cpa;
      doc.text(monthLabelShort(f.mes), colX[0], y);
      doc.text("$" + fmtMoney(f.spread), colX[1], y);
      doc.text("$" + fmtMoney(f.cpa), colX[2], y);
      doc.text("$" + fmtMoney(ingreso), colX[3], y);
      doc.text("$" + fmtMoney(f.gastos), colX[4], y);
      doc.text("$" + fmtMoney(f.ahorros), colX[5], y);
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
