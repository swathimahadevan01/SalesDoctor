import { Download, CheckCircle2, AlertTriangle } from "lucide-react";
import type {
  CleanSaleRecord,
  ColumnMapping,
  DataHygieneReport,
} from "../lib/salesEngine";
import { exportCleanedCsv } from "../lib/salesEngine";

interface DataHygieneViewProps {
  hygiene: DataHygieneReport;
  records: CleanSaleRecord[];
  headers: string[];
  mapping: ColumnMapping;
  onUpdateMapping: (next: ColumnMapping) => void;
}

export function DataHygieneView({
  hygiene,
  records,
  headers,
  mapping,
  onUpdateMapping,
}: DataHygieneViewProps) {
  const handleDownloadCleanedCsv = () => {
    const csv = exportCleanedCsv(records);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cleaned_${hygiene.datasetName.replace(/\.(xlsx|xls|csv)$/i, "")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalRemoved =
    hygiene.duplicatesRemoved +
    hygiene.invalidDateRowsDropped +
    hygiene.invalidRevenueRowsDropped;

  return (
    <div className="space-y-6">
      {/* Top Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Raw Rows Ingested</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {hygiene.rawRowCount.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {hygiene.cleanedRowCount.toLocaleString()} validated records retained
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Duplicates Removed</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-amber-700 mt-1">
            {hygiene.duplicatesRemoved.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Exact Order ID & SKU-date matches
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Corrupted Rows Dropped</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-red-600 mt-1">
            {(
              hygiene.invalidDateRowsDropped + hygiene.invalidRevenueRowsDropped
            ).toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {hygiene.invalidDateRowsDropped} bad dates ·{" "}
            {hygiene.invalidRevenueRowsDropped} invalid amounts
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Missing Cells Imputed</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {hygiene.imputedCellsCount.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {totalRemoved} total rows excluded from model
          </div>
        </div>
      </div>

      {/* Column Mapping & Cleaning Pipeline Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Field Hygiene Audit Table */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-[15px] font-semibold text-slate-900">
                Missing Value & Schema Audit
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Field-level inspection of null values and deterministic repair rules
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadCleanedCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Cleaned CSV
            </button>
          </div>

          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">Canonical Field</th>
                <th className="py-2.5 px-4">Mapped Column</th>
                <th className="py-2.5 px-4 text-right">Missing Count</th>
                <th className="py-2.5 px-5">Deterministic Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {hygiene.missingByField.map((item) => (
                <tr key={item.field} className="h-10 hover:bg-slate-50/70">
                  <td className="py-2 px-5 font-medium text-slate-900">
                    {item.field}
                  </td>
                  <td className="py-2 px-4 font-mono text-xs text-slate-600">
                    {item.columnName}
                  </td>
                  <td
                    className={`py-2 px-4 text-right font-mono tabular-nums font-medium ${
                      item.missingCount > 0 ? "text-amber-700" : "text-emerald-700"
                    }`}
                  >
                    {item.missingCount}
                  </td>
                  <td className="py-2 px-5 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      {item.missingCount > 0 ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                      {item.actionTaken}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Column Mapping Configurator */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-[15px] font-semibold text-slate-900">
            Schema Column Mapping
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Adjust how raw spreadsheet columns map into SalesDoctor diagnostics
          </p>

          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { key: "date", label: "Order Date *" },
                { key: "product", label: "Product / SKU *" },
                { key: "revenue", label: "Revenue / Sales *" },
                { key: "units", label: "Units / Quantity" },
                { key: "region", label: "Region / Store" },
                { key: "category", label: "Category" },
                { key: "unitPrice", label: "Unit Price" },
                { key: "orderId", label: "Order ID" },
              ] as const
            ).map((field) => (
              <label key={field.key} className="block">
                <span className="block text-[11px] font-medium text-slate-600 mb-1">
                  {field.label}
                </span>
                <select
                  value={mapping[field.key]}
                  onChange={(e) =>
                    onUpdateMapping({ ...mapping, [field.key]: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600 font-mono"
                >
                  <option value="">(None / Auto)</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Duplicate Samples Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-[15px] font-semibold text-slate-900">
            Removed Duplicate Rows Sample
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing up to 8 duplicate transaction records excluded to prevent double-counting
          </p>
        </div>

        {hygiene.duplicateSamples.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            Zero duplicate transactions detected in this file.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-5">Source Row #</th>
                  <th className="py-2.5 px-4">Order ID</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Region</th>
                  <th className="py-2.5 px-5 text-right">Duplicate Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {hygiene.duplicateSamples.map((dup) => (
                  <tr key={`${dup.rowIndex}-${dup.orderId}`} className="h-9">
                    <td className="py-1.5 px-5 font-mono tabular-nums text-slate-500">
                      #{dup.rowIndex}
                    </td>
                    <td className="py-1.5 px-4 font-mono text-slate-800">
                      {dup.orderId}
                    </td>
                    <td className="py-1.5 px-4 font-mono tabular-nums text-slate-600">
                      {dup.dateISO}
                    </td>
                    <td className="py-1.5 px-4 text-slate-900">{dup.product}</td>
                    <td className="py-1.5 px-4 text-slate-600">{dup.region}</td>
                    <td className="py-1.5 px-5 text-right font-mono tabular-nums text-amber-700">
                      ${dup.revenue.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
