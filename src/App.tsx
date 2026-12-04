import { useMemo, useState } from "react";
import {
  BarChart3,
  Bot,
  Database,
  FileDown,
  Menu,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import {
  buildAIContextPayload,
  buildMonthlySeries,
  cleanSalesDataset,
  computeDropDiagnostics,
  detectSharpestDropPair,
  inferColumnMapping,
  type ColumnMapping,
  type RawDataset,
} from "./lib/salesEngine";
import {
  getApparelSampleDataset,
  getOmniRetailSampleDataset,
} from "./lib/sampleDatasets";
import {
  buildDeterministicSummary,
  generateOnePagePdfReport,
  type ReportSummaryContent,
} from "./lib/pdfReport";
import { MonthlyTrendChart } from "./components/MonthlyTrendChart";
import { DropWaterfallChart } from "./components/DropWaterfallChart";
import { AttributionTables } from "./components/AttributionTables";
import { DataHygieneView } from "./components/DataHygieneView";
import { SqlExplorerView } from "./components/SqlExplorerView";
import { AiDiagnosticPanel } from "./components/AiDiagnosticPanel";
import { UploadModal } from "./components/UploadModal";

type ActiveTab = "overview" | "analyst" | "hygiene" | "sql";

function fmtMoney(n: number): string {
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return n < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export default function App() {
  const initialDataset = useMemo(() => getOmniRetailSampleDataset(), []);
  const [rawDataset, setRawDataset] = useState<RawDataset>(initialDataset);
  const [mapping, setMapping] = useState<ColumnMapping>(() =>
    inferColumnMapping(initialDataset.headers)
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const { records, hygiene } = useMemo(
    () => cleanSalesDataset(rawDataset, mapping),
    [rawDataset, mapping]
  );

  const monthlySeries = useMemo(() => buildMonthlySeries(records), [records]);
  const defaultPair = useMemo(
    () => detectSharpestDropPair(monthlySeries),
    [monthlySeries]
  );

  const [selectedBaseline, setSelectedBaseline] = useState<string | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);

  const baselineMonth =
    selectedBaseline && monthlySeries.some((m) => m.monthKey === selectedBaseline)
      ? selectedBaseline
      : defaultPair.baselineMonth;
  const targetMonth =
    selectedTarget && monthlySeries.some((m) => m.monthKey === selectedTarget)
      ? selectedTarget
      : defaultPair.targetMonth;

  const diagnostics = useMemo(
    () => computeDropDiagnostics(records, baselineMonth, targetMonth),
    [records, baselineMonth, targetMonth]
  );

  const applyDataset = (dataset: RawDataset, nextMapping: ColumnMapping) => {
    setRawDataset(dataset);
    setMapping(nextMapping);
    setSelectedBaseline(null);
    setSelectedTarget(null);
    setActiveTab("overview");
  };

  const handleSelectPreset = (presetId: "omniretail" | "apparel") => {
    const ds =
      presetId === "omniretail"
        ? getOmniRetailSampleDataset()
        : getApparelSampleDataset();
    applyDataset(ds, inferColumnMapping(ds.headers));
  };

  const handleSelectTargetFromChart = (monthKey: string) => {
    const idx = monthlySeries.findIndex((m) => m.monthKey === monthKey);
    if (idx > 0) {
      setSelectedBaseline(monthlySeries[idx - 1].monthKey);
      setSelectedTarget(monthKey);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    setPdfNotice(null);
    try {
      let summary: ReportSummaryContent = buildDeterministicSummary(diagnostics);
      try {
        const res = await fetch("/api/report-summary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            context: buildAIContextPayload(diagnostics, hygiene),
          }),
        });
        if (res.ok) {
          const aiJson = (await res.json()) as Partial<ReportSummaryContent>;
          if (aiJson.headline && Array.isArray(aiJson.findings) && aiJson.findings.length > 0) {
            summary = {
              headline: aiJson.headline,
              findings: aiJson.findings,
              actions: Array.isArray(aiJson.actions) && aiJson.actions.length > 0
                ? aiJson.actions
                : summary.actions,
            };
          }
        }
      } catch {
        // Fallback to deterministic executive summary if API unreachable
      }

      generateOnePagePdfReport(diagnostics, hygiene, summary);
      setPdfNotice(`Exported SalesDoctor_Report_${diagnostics.targetMonth}.pdf`);
      setTimeout(() => setPdfNotice(null), 3500);
    } finally {
      setExportingPdf(false);
    }
  };

  const navItems: { id: ActiveTab; label: string; icon: typeof BarChart3 }[] = [
    { id: "overview", label: "Drop Diagnostics", icon: BarChart3 },
    { id: "analyst", label: "AI Analyst", icon: Bot },
    { id: "hygiene", label: "Data Hygiene", icon: ShieldCheck },
    { id: "sql", label: "SQL Inspector", icon: Database },
  ];

  const activeNavLabel =
    navItems.find((n) => n.id === activeTab)?.label ?? "Drop Diagnostics";

  const topDropProduct = diagnostics.productBreakdown[0];
  const topDropRegion = diagnostics.regionBreakdown[0];

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Workspace Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              SalesDoctor
            </span>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1" aria-label="Workspace sections">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-[13px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Period Comparison Controls */}
          {monthlySeries.length >= 2 && (
            <div className="mx-3 mt-4 p-3.5 border border-slate-200 rounded-xl bg-slate-50/70 space-y-3">
              <div className="text-[11px] font-semibold text-slate-500">
                Comparison Window
              </div>

              <label className="block">
                <span className="block text-[11px] text-slate-500 mb-1">
                  Baseline Month
                </span>
                <select
                  value={baselineMonth}
                  onChange={(e) => setSelectedBaseline(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  {monthlySeries.map((m) => (
                    <option key={m.monthKey} value={m.monthKey}>
                      {m.monthLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-[11px] text-slate-500 mb-1">
                  Target Drop Month
                </span>
                <select
                  value={targetMonth}
                  onChange={(e) => setSelectedTarget(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  {monthlySeries.map((m) => (
                    <option key={m.monthKey} value={m.monthKey}>
                      {m.monthLabel}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>

        {/* Active Dataset Footer */}
        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <div className="text-[11px] text-slate-500 truncate font-medium">
            {hygiene.datasetName}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500">
            {hygiene.cleanedRowCount.toLocaleString()} clean rows ·{" "}
            {hygiene.duplicatesRemoved} dupes removed
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleSelectPreset("omniretail")}
              className={`flex-1 py-1.5 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                hygiene.datasetName.includes("OmniRetail")
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              OmniRetail
            </button>
            <button
              type="button"
              onClick={() => handleSelectPreset("apparel")}
              className={`flex-1 py-1.5 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                hygiene.datasetName.includes("Harborline")
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Apparel
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left, 2 Action Buttons Right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-semibold text-slate-900">SalesDoctor</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 truncate">{activeNavLabel}</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="hidden sm:inline font-mono text-xs text-slate-500 whitespace-nowrap">
                {diagnostics.baselineLabel} vs {diagnostics.targetLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Upload CSV / Excel</span><span className="sm:hidden">Upload</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exportingPdf || records.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{exportingPdf ? "Generating PDF..." : "Export PDF Report"}</span><span className="sm:hidden">{exportingPdf ? "..." : "PDF"}</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto space-y-6">
          {pdfNotice && (
            <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-medium">
              {pdfNotice}
            </div>
          )}

          {activeTab === "overview" && (
            <>
              {/* 4-Column KPI Strip */}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">
                    Net Revenue Shift ({diagnostics.targetLabel})
                  </div>
                  <div
                    className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
                      diagnostics.totalDeltaDollar < 0
                        ? "text-red-600"
                        : "text-emerald-600"
                    }`}
                  >
                    {diagnostics.totalDeltaDollar < 0 ? "▼ " : "▲ "}
                    {fmtMoney(diagnostics.totalDeltaDollar)}
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums mt-1">
                    {diagnostics.totalDeltaPct >= 0 ? "+" : ""}
                    {diagnostics.totalDeltaPct}% vs {fmtMoney(diagnostics.baselineRevenue)}{" "}
                    ({diagnostics.baselineLabel})
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">
                    Volume vs. Price Decomposition
                  </div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                    {fmtMoney(diagnostics.volumeEffectDollar)}
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums mt-1">
                    Volume ({diagnostics.unitsDelta.toLocaleString()} units) · Price/Mix:{" "}
                    {fmtMoney(diagnostics.priceMixEffectDollar)}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Primary Drop-Causing SKU</div>
                  <div className="text-lg font-semibold text-slate-900 mt-1 truncate">
                    {topDropProduct ? topDropProduct.name : "—"}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-red-600 mt-1">
                    {topDropProduct
                      ? `${fmtMoney(topDropProduct.deltaDollar)} · ${topDropProduct.shareOfDropPct}% of total drop`
                      : "No contraction"}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Hardest-Hit Region</div>
                  <div className="text-lg font-semibold text-slate-900 mt-1 truncate">
                    {topDropRegion ? topDropRegion.name : "—"}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-600 mt-1">
                    {topDropRegion
                      ? `${fmtMoney(topDropRegion.deltaDollar)} (${topDropRegion.shareOfDropPct}% share)`
                      : "—"}
                  </div>
                </div>
              </section>

              {/* Charts Split: Trajectory + Waterfall Bridge */}
              <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
                <div className="xl:col-span-6 flex">
                  <div className="w-full">
                    <MonthlyTrendChart
                      series={diagnostics.monthlySeries}
                      baselineMonth={baselineMonth}
                      targetMonth={targetMonth}
                      onSelectTargetMonth={handleSelectTargetFromChart}
                    />
                  </div>
                </div>
                <div className="xl:col-span-6 flex">
                  <div className="w-full">
                    <DropWaterfallChart diagnostics={diagnostics} />
                  </div>
                </div>
              </section>

              {/* Quick AI Explanation Callout Bar (Clean flat container, zero thick left border) */}
              <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-slate-900">
                    Need the root-cause narrative behind these numbers?
                  </div>
                  <div className="text-xs text-slate-500">
                    Launch the AI Diagnostic Analyst grounded strictly in your{" "}
                    {diagnostics.baselineLabel} → {diagnostics.targetLabel} variance metrics, or inspect the raw hygiene audit ({hygiene.duplicatesRemoved} duplicates removed).
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab("hygiene")}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View Data Hygiene
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("analyst")}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Ask AI Why Sales Dropped
                  </button>
                </div>
              </section>

              {/* Attribution Breakdown Table */}
              <AttributionTables diagnostics={diagnostics} />
            </>
          )}

          {activeTab === "analyst" && (
            <AiDiagnosticPanel diagnostics={diagnostics} hygiene={hygiene} />
          )}

          {activeTab === "hygiene" && (
            <DataHygieneView
              hygiene={hygiene}
              records={records}
              headers={rawDataset.headers}
              mapping={mapping}
              onUpdateMapping={(next) => setMapping(next)}
            />
          )}

          {activeTab === "sql" && (
            <SqlExplorerView
              records={records}
              baselineMonth={baselineMonth}
              targetMonth={targetMonth}
            />
          )}
        </main>
      </div>

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onApplyDataset={applyDataset}
        onSelectPreset={handleSelectPreset}
      />
    </div>
  );
}
