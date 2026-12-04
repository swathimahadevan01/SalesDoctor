import { jsPDF } from "jspdf";
import type { DataHygieneReport, DropDiagnostics } from "./salesEngine";

export interface ReportSummaryContent {
  headline: string;
  findings: string[];
  actions: string[];
}

function fmtMoney(n: number): string {
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return n < 0 ? `-Rs ${formatted}` : `Rs ${formatted}`;
}

export function buildDeterministicSummary(d: DropDiagnostics): ReportSummaryContent {
  const topProduct = d.productBreakdown[0];
  const topRegion = d.regionBreakdown[0];
  const primaryDriver =
    Math.abs(d.volumeEffectDollar) >= Math.abs(d.priceMixEffectDollar)
      ? `unit volume contraction (${d.unitsDelta.toLocaleString()} units, ${fmtMoney(d.volumeEffectDollar)})`
      : `average selling price / mix compression (${fmtMoney(d.priceMixEffectDollar)})`;

  const headline = `${d.targetLabel} revenue shifted by ${fmtMoney(d.totalDeltaDollar)} (${d.totalDeltaPct}%) versus ${d.baselineLabel}, driven primarily by ${primaryDriver}.`;

  const findings: string[] = [];
  if (topProduct) {
    findings.push(
      `Top Impact SKU: ${topProduct.name} accounted for ${topProduct.shareOfDropPct}% of total contraction (${fmtMoney(topProduct.deltaDollar)}, ${topProduct.unitsDelta} units).`
    );
  }
  if (topRegion) {
    findings.push(
      `Primary Regional Drag: ${topRegion.name} shifted by ${fmtMoney(topRegion.deltaDollar)} (${topRegion.deltaPct ?? 0}%), representing ${topRegion.shareOfDropPct}% of the net drop.`
    );
  }
  findings.push(
    `Price vs. Volume Bridge: Volume impact contributed ${fmtMoney(d.volumeEffectDollar)}, while price/mix contributed ${fmtMoney(d.priceMixEffectDollar)}.`
  );

  const actions: string[] = [
    topProduct && topRegion
      ? `Audit inventory & fulfillment SLA for ${topProduct.name} in ${topRegion.name} to recover lost unit volume.`
      : "Audit top declining SKUs for stockouts and distributor bottlenecks.",
    `Review promotional discounting thresholds where average selling price declined (${d.priceDeltaPct}% period shift).`,
    "Deploy weekly regional sell-through alerts comparing rolling 14-day unit velocity against prior-month baseline.",
  ];

  return { headline, findings, actions };
}

export function generateOnePagePdfReport(
  diagnostics: DropDiagnostics,
  hygiene: DataHygieneReport,
  summary: ReportSummaryContent
): void {
  const rs = (t: string) => t.replace(/₹/g, "Rs ");
  summary = { headline: rs(summary.headline), findings: summary.findings.map(rs), actions: summary.actions.map(rs) };
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentW = pageW - margin * 2;
  let y = 16;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("SalesDoctor — Executive Revenue Diagnostic", margin, 12.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Dataset: ${hygiene.datasetName}   |   Period: ${diagnostics.baselineLabel} vs ${diagnostics.targetLabel}   |   Generated: ${new Date().toLocaleDateString()}`,
    margin,
    20.5
  );

  y = 37;

  // Headline diagnosis box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 18, 2, 2, "FD");
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("DIAGNOSTIC HEADLINE", margin + 4, y + 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const headlineLines = doc.splitTextToSize(summary.headline, contentW - 8);
  doc.text(headlineLines, margin + 4, y + 11.5);
  y += 24;

  // 4-metric strip
  const boxW = (contentW - 9) / 4;
  const kpis = [
    {
      label: `${diagnostics.targetLabel} Revenue`,
      val: fmtMoney(diagnostics.targetRevenue),
      sub: `vs ${fmtMoney(diagnostics.baselineRevenue)}`,
    },
    {
      label: "Net Revenue Shift",
      val: fmtMoney(diagnostics.totalDeltaDollar),
      sub: `${diagnostics.totalDeltaPct}% MoM`,
    },
    {
      label: "Volume Effect",
      val: fmtMoney(diagnostics.volumeEffectDollar),
      sub: `${diagnostics.unitsDelta >= 0 ? "+" : ""}${diagnostics.unitsDelta.toLocaleString()} units`,
    },
    {
      label: "Price / Mix Effect",
      val: fmtMoney(diagnostics.priceMixEffectDollar),
      sub: `ASP ${fmtMoney(diagnostics.targetAvgPrice)}`,
    },
  ];

  kpis.forEach((k, idx) => {
    const x = margin + idx * (boxW + 3);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, boxW, 20, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 3, y + 5.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(idx === 1 && diagnostics.totalDeltaDollar < 0 ? 220 : 15, idx === 1 && diagnostics.totalDeltaDollar < 0 ? 38 : 23, idx === 1 && diagnostics.totalDeltaDollar < 0 ? 38 : 42);
    doc.text(k.val, x + 3, y + 12.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(k.sub, x + 3, y + 17.5);
  });

  y += 27;

  // Top Drop-Causing Products Table
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text("Top Drop-Causing Products", margin, y);
  y += 4;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentW, 7, "F");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text("Product", margin + 2, y + 4.8);
  doc.text(diagnostics.baselineLabel, margin + 84, y + 4.8, { align: "right" });
  doc.text(diagnostics.targetLabel, margin + 112, y + 4.8, { align: "right" });
  doc.text("Revenue Delta", margin + 142, y + 4.8, { align: "right" });
  doc.text("Share of Drop", margin + contentW - 2, y + 4.8, { align: "right" });
  y += 7;

  const topProducts = diagnostics.productBreakdown.slice(0, 5);
  doc.setFont("helvetica", "normal");
  topProducts.forEach((p, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentW, 7, "F");
    }
    doc.setTextColor(15, 23, 42);
    doc.text(p.name.slice(0, 34), margin + 2, y + 4.8);
    doc.text(fmtMoney(p.baselineRevenue), margin + 84, y + 4.8, { align: "right" });
    doc.text(fmtMoney(p.targetRevenue), margin + 112, y + 4.8, { align: "right" });
    doc.setTextColor(p.deltaDollar < 0 ? 220 : 22, p.deltaDollar < 0 ? 38 : 163, p.deltaDollar < 0 ? 38 : 74);
    doc.text(fmtMoney(p.deltaDollar), margin + 142, y + 4.8, { align: "right" });
    doc.setTextColor(15, 23, 42);
    doc.text(`${p.shareOfDropPct.toFixed(1)}%`, margin + contentW - 2, y + 4.8, { align: "right" });
    y += 7;
  });

  y += 7;

  // Regional Breakdown Table
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text("Regional Impact Breakdown", margin, y);
  y += 4;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentW, 7, "F");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text("Region", margin + 2, y + 4.8);
  doc.text(diagnostics.baselineLabel, margin + 84, y + 4.8, { align: "right" });
  doc.text(diagnostics.targetLabel, margin + 112, y + 4.8, { align: "right" });
  doc.text("Revenue Delta", margin + 142, y + 4.8, { align: "right" });
  doc.text("Share of Drop", margin + contentW - 2, y + 4.8, { align: "right" });
  y += 7;

  doc.setFont("helvetica", "normal");
  diagnostics.regionBreakdown.slice(0, 5).forEach((r, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentW, 7, "F");
    }
    doc.setTextColor(15, 23, 42);
    doc.text(r.name.slice(0, 34), margin + 2, y + 4.8);
    doc.text(fmtMoney(r.baselineRevenue), margin + 84, y + 4.8, { align: "right" });
    doc.text(fmtMoney(r.targetRevenue), margin + 112, y + 4.8, { align: "right" });
    doc.setTextColor(r.deltaDollar < 0 ? 220 : 22, r.deltaDollar < 0 ? 38 : 163, r.deltaDollar < 0 ? 38 : 74);
    doc.text(fmtMoney(r.deltaDollar), margin + 142, y + 4.8, { align: "right" });
    doc.setTextColor(15, 23, 42);
    doc.text(`${r.shareOfDropPct.toFixed(1)}%`, margin + contentW - 2, y + 4.8, { align: "right" });
    y += 7;
  });

  y += 8;

  // Root-Cause Findings & Recommended Actions (2 columns)
  const colW = (contentW - 6) / 2;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text("Key Diagnostic Findings", margin, y);
  doc.text("Suggested Commercial Actions", margin + colW + 6, y);
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);

  let yLeft = y;
  summary.findings.slice(0, 3).forEach((f, i) => {
    const lines = doc.splitTextToSize(`${i + 1}. ${f}`, colW);
    doc.text(lines, margin, yLeft);
    yLeft += lines.length * 4.2 + 2.5;
  });

  let yRight = y;
  summary.actions.slice(0, 3).forEach((a, i) => {
    const lines = doc.splitTextToSize(`${i + 1}. ${a}`, colW);
    doc.text(lines, margin + colW + 6, yRight);
    yRight += lines.length * 4.2 + 2.5;
  });

  // Footer: Data Hygiene Audit
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, 276, pageW - margin, 276);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Data Hygiene Audit: ${hygiene.rawRowCount} raw rows ingested · ${hygiene.cleanedRowCount} clean rows analyzed · ${hygiene.duplicatesRemoved} duplicates removed · ${hygiene.imputedCellsCount} missing cells imputed`,
    margin,
    282
  );

  const safeMonth = diagnostics.targetMonth.replace(/[^a-zA-Z0-9-]/g, "");
  doc.save(`SalesDoctor_Report_${safeMonth}.pdf`);
}
