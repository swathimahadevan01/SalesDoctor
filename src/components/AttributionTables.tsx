import { useMemo, useState } from "react";
import { Search, ArrowUpDown } from "lucide-react";
import type { DropDiagnostics } from "../lib/salesEngine";

interface AttributionTablesProps {
  diagnostics: DropDiagnostics;
}

type DimensionTab = "products" | "regions" | "categories" | "hotspots";
type SortMode = "delta_asc" | "share_desc" | "baseline_desc";

function fmtMoney(n: number): string {
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return n < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function AttributionTables({ diagnostics }: AttributionTablesProps) {
  const [tab, setTab] = useState<DimensionTab>("products");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("delta_asc");

  const filteredAttribution = useMemo(() => {
    const source =
      tab === "products"
        ? diagnostics.productBreakdown
        : tab === "regions"
          ? diagnostics.regionBreakdown
          : diagnostics.categoryBreakdown;

    const q = search.trim().toLowerCase();
    const filtered = q
      ? source.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            (r.secondary && r.secondary.toLowerCase().includes(q))
        )
      : source;

    return [...filtered].sort((a, b) => {
      if (sortMode === "delta_asc") return a.deltaDollar - b.deltaDollar;
      if (sortMode === "share_desc") return b.shareOfDropPct - a.shareOfDropPct;
      return b.baselineRevenue - a.baselineRevenue;
    });
  }, [tab, diagnostics, search, sortMode]);

  const filteredHotspots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return diagnostics.topHotspots.filter(
      (h) =>
        !q ||
        h.product.toLowerCase().includes(q) ||
        h.region.toLowerCase().includes(q) ||
        h.category.toLowerCase().includes(q)
    );
  }, [diagnostics.topHotspots, search]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">
            Drop Breakdown Ledger
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Exact rupee variance, unit shift, and contribution to total drop ({diagnostics.baselineLabel} vs {diagnostics.targetLabel})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented Dimension Tabs */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: "products", label: "Products" },
                { id: "regions", label: "Regions" },
                { id: "categories", label: "Categories" },
                { id: "hotspots", label: "SKU × Region" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Search input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter items..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 w-44"
            />
          </div>

          {tab !== "hotspots" && (
            <button
              type="button"
              onClick={() =>
                setSortMode((prev) =>
                  prev === "delta_asc"
                    ? "share_desc"
                    : prev === "share_desc"
                      ? "baseline_desc"
                      : "delta_asc"
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
              {sortMode === "delta_asc"
                ? "Sort: Steepest Drop"
                : sortMode === "share_desc"
                  ? "Sort: Drop Share"
                  : "Sort: Baseline Rev"}
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        {tab === "hotspots" ? (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">Product / SKU</th>
                <th className="py-2.5 px-4">Region</th>
                <th className="py-2.5 px-4 text-right">{diagnostics.baselineLabel}</th>
                <th className="py-2.5 px-4 text-right">{diagnostics.targetLabel}</th>
                <th className="py-2.5 px-4 text-right">Revenue Delta</th>
                <th className="py-2.5 px-4 text-right">Units Delta</th>
                <th className="py-2.5 px-5 text-right">Share of Drop</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {filteredHotspots.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 text-xs">
                    No matching SKU × Region combinations found.
                  </td>
                </tr>
              ) : (
                filteredHotspots.map((row) => (
                  <tr
                    key={`${row.product}-${row.region}`}
                    className="hover:bg-slate-50/80 transition-colors h-10"
                  >
                    <td className="py-2 px-5 font-medium text-slate-900">
                      <div>{row.product}</div>
                      <div className="text-[11px] text-slate-500 font-normal">
                        {row.category}
                      </div>
                    </td>
                    <td className="py-2 px-4 text-slate-700">{row.region}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600">
                      {fmtMoney(row.baselineRevenue)}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900 font-medium">
                      {fmtMoney(row.targetRevenue)}
                    </td>
                    <td
                      className={`py-2 px-4 text-right font-mono tabular-nums font-semibold ${
                        row.deltaDollar < 0 ? "text-red-600" : "text-emerald-600"
                      }`}
                    >
                      {row.deltaDollar < 0 ? "▼ " : "▲ "}
                      {fmtMoney(row.deltaDollar)}
                      {row.deltaPct !== null && (
                        <span className="text-[11px] font-normal ml-1 text-slate-500">
                          ({row.deltaPct > 0 ? "+" : ""}
                          {row.deltaPct}%)
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-2 px-4 text-right font-mono tabular-nums ${
                        row.unitsDelta < 0 ? "text-red-600" : "text-emerald-600"
                      }`}
                    >
                      {row.unitsDelta > 0 ? "+" : ""}
                      {row.unitsDelta.toLocaleString()}
                    </td>
                    <td className="py-2 px-5 text-right font-mono tabular-nums text-slate-800">
                      <div className="inline-flex items-center justify-end gap-2.5 w-28">
                        <div className="w-14 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-red-600 rounded-full"
                            style={{
                              width: `${Math.min(100, Math.max(0, row.shareOfDropPct))}%`,
                            }}
                          />
                        </div>
                        <span>{row.shareOfDropPct.toFixed(1)}%</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">
                  {tab === "products"
                    ? "Product / SKU"
                    : tab === "regions"
                      ? "Region"
                      : "Category"}
                </th>
                <th className="py-2.5 px-4 text-right">{diagnostics.baselineLabel}</th>
                <th className="py-2.5 px-4 text-right">{diagnostics.targetLabel}</th>
                <th className="py-2.5 px-4 text-right">Revenue Delta</th>
                <th className="py-2.5 px-4 text-right">Units Delta</th>
                <th className="py-2.5 px-4 text-right">Avg Price Shift</th>
                <th className="py-2.5 px-5 text-right">Share of Drop</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {filteredAttribution.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 text-xs">
                    No matching rows found.
                  </td>
                </tr>
              ) : (
                filteredAttribution.map((row) => {
                  const aspShift = row.targetAvgPrice - row.baselineAvgPrice;
                  return (
                    <tr
                      key={row.name}
                      className="hover:bg-slate-50/80 transition-colors h-10"
                    >
                      <td className="py-2 px-5 font-medium text-slate-900">
                        <div>{row.name}</div>
                        {row.secondary && (
                          <div className="text-[11px] text-slate-500 font-normal">
                            {row.secondary}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600">
                        {fmtMoney(row.baselineRevenue)}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900 font-medium">
                        {fmtMoney(row.targetRevenue)}
                      </td>
                      <td
                        className={`py-2 px-4 text-right font-mono tabular-nums font-semibold ${
                          row.deltaDollar < 0 ? "text-red-600" : "text-emerald-600"
                        }`}
                      >
                        {row.deltaDollar < 0 ? "▼ " : "▲ "}
                        {fmtMoney(row.deltaDollar)}
                        {row.deltaPct !== null && (
                          <span className="text-[11px] font-normal ml-1 text-slate-500">
                            ({row.deltaPct > 0 ? "+" : ""}
                            {row.deltaPct}%)
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-2 px-4 text-right font-mono tabular-nums ${
                          row.unitsDelta < 0 ? "text-red-600" : "text-emerald-600"
                        }`}
                      >
                        {row.unitsDelta > 0 ? "+" : ""}
                        {row.unitsDelta.toLocaleString()}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600">
                        {fmtMoney(row.baselineAvgPrice)} → {fmtMoney(row.targetAvgPrice)}
                        {Math.abs(aspShift) >= 0.5 && (
                          <span
                            className={`ml-1 text-[11px] ${
                              aspShift < 0 ? "text-red-600" : "text-emerald-600"
                            }`}
                          >
                            ({aspShift < 0 ? "" : "+"}
                            {fmtMoney(aspShift)})
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-5 text-right font-mono tabular-nums text-slate-800">
                        <div className="inline-flex items-center justify-end gap-2.5 w-28">
                          <div className="w-14 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-red-600 rounded-full"
                              style={{
                                width: `${Math.min(100, Math.max(0, row.shareOfDropPct))}%`,
                              }}
                            />
                          </div>
                          <span>{row.shareOfDropPct.toFixed(1)}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
