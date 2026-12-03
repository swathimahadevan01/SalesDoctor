import { useEffect, useState } from "react";
import { Play, Download } from "lucide-react";
import type { CleanSaleRecord } from "../lib/salesEngine";
import { executeSalesSql, getSqlPresets, type SqlResult } from "../lib/sqlEngine";

interface SqlExplorerViewProps {
  records: CleanSaleRecord[];
  baselineMonth: string;
  targetMonth: string;
}

export function SqlExplorerView({
  records,
  baselineMonth,
  targetMonth,
}: SqlExplorerViewProps) {
  const presets = getSqlPresets(targetMonth, baselineMonth);
  const [query, setQuery] = useState(presets[0].query);
  const [result, setResult] = useState<SqlResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runQuery = (sqlToRun: string) => {
    try {
      setError(null);
      const res = executeSalesSql(records, sqlToRun);
      setResult(res);
    } catch (err: unknown) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Query execution failed.");
    }
  };

  useEffect(() => {
    runQuery(query);
    // Re-evaluate automatically when dataset changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records]);

  const handleSelectPreset = (presetQuery: string) => {
    setQuery(presetQuery);
    runQuery(presetQuery);
  };

  const handleExportResultCsv = () => {
    if (!result || result.rows.length === 0) return;
    const header = result.columns.join(",");
    const lines = result.rows.map((row) =>
      result.columns
        .map((c) => {
          const val = row[c] ?? "";
          return typeof val === "string" ? `"${val.replace(/"/g, '""')}"` : String(val);
        })
        .join(",")
    );
    const blob = new Blob([[header, ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "salesdoctor_sql_result.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Presets + Editor */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">
              SQL Diagnostic Inspector
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Query the cleaned <span className="font-mono text-slate-700">sales</span> table (
              {records.length.toLocaleString()} rows) · Columns:{" "}
              <span className="font-mono text-slate-700">
                order_id, date, month, product, category, region, units, unit_price, revenue
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => runQuery(query)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Run Query
          </button>
        </div>

        {/* Preset Query Tabs */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => handleSelectPreset(p.query)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={p.description}
            >
              {p.label}
            </button>
          ))}
        </div>

        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              runQuery(query);
            }
          }}
          rows={5}
          spellCheck={false}
          aria-label="SQL query editor"
          className="w-full p-3.5 font-mono text-xs bg-slate-950 text-slate-100 rounded-lg border border-slate-800 focus:outline-none focus:border-blue-500 leading-relaxed resize-y"
        />

        {error && (
          <div className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-mono">
            SQL Error: {error}
          </div>
        )}
      </div>

      {/* Results Grid */}
      {result && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="text-xs text-slate-600 font-mono tabular-nums">
              {result.rowCount.toLocaleString()} rows returned · {result.executionMs} ms
            </div>
            <button
              type="button"
              onClick={handleExportResultCsv}
              disabled={result.rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                <tr className="text-[11px] font-semibold text-slate-500 font-mono">
                  {result.columns.map((col) => (
                    <th key={col} className="py-2.5 px-4 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {result.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(1, result.columns.length)}
                      className="py-8 text-center text-xs text-slate-500"
                    >
                      Query returned 0 rows.
                    </td>
                  </tr>
                ) : (
                  result.rows.slice(0, 200).map((row, idx) => (
                    <tr key={idx} className="h-9 hover:bg-slate-50/70">
                      {result.columns.map((col) => {
                        const val = row[col];
                        const isNum = typeof val === "number";
                        return (
                          <td
                            key={col}
                            className={`py-1.5 px-4 whitespace-nowrap ${
                              isNum
                                ? "font-mono tabular-nums text-slate-900"
                                : "text-slate-700"
                            }`}
                          >
                            {isNum
                              ? col.includes("revenue") || col.includes("price")
                                ? `$${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                : val.toLocaleString("en-US")
                              : String(val ?? "")}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
