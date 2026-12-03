import { useRef, useState } from "react";
import { Upload, X, FileSpreadsheet, AlertCircle } from "lucide-react";
import {
  inferColumnMapping,
  parseSpreadsheetFile,
  type ColumnMapping,
  type RawDataset,
} from "../lib/salesEngine";

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onApplyDataset: (dataset: RawDataset, mapping: ColumnMapping) => void;
  onSelectPreset: (presetId: "omniretail" | "apparel") => void;
}

export function UploadModal({
  open,
  onClose,
  onApplyDataset,
  onSelectPreset,
}: UploadModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDataset, setPendingDataset] = useState<RawDataset | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);

  if (!open) return null;

  const handleFile = async (file: File) => {
    setError(null);
    setParsing(true);
    try {
      const parsed = await parseSpreadsheetFile(file);
      const inferred = inferColumnMapping(parsed.headers);
      setPendingDataset(parsed);
      setMapping(inferred);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not parse spreadsheet.");
    } finally {
      setParsing(false);
    }
  };

  const handleConfirm = () => {
    if (!pendingDataset || !mapping) return;
    if (!mapping.date || !mapping.product || (!mapping.revenue && !mapping.unitPrice)) {
      setError("Please map at least Date, Product, and Revenue (or Unit Price).");
      return;
    }
    onApplyDataset(pendingDataset, mapping);
    setPendingDataset(null);
    setMapping(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upload Retail Sales Data"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Load Sales CSV or Excel File
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Supports .csv, .xlsx, and .xls files with automatic column inference
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {!pendingDataset ? (
            <>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFile(file);
                }}
                onClick={() => inputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                  dragging
                    ? "border-blue-600 bg-blue-50/40"
                    : "border-slate-200 hover:border-slate-300 bg-slate-50/60"
                }`}
              >
                <Upload className="w-6 h-6 text-slate-500 mx-auto mb-2.5" />
                <div className="text-sm font-medium text-slate-900">
                  {parsing
                    ? "Reading spreadsheet..."
                    : "Drop your CSV or Excel file here, or click to browse"}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Processed locally in-browser · Automatically removes duplicates and repairs missing fields
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                  }}
                />
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs font-medium text-slate-600 mb-2.5">
                  Or load a sample retail benchmark dataset
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPreset("omniretail");
                      onClose();
                    }}
                    className="flex items-start gap-2.5 p-3 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        OmniRetail FY2025
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        8 SKUs · 4 regions · Sharp October stockout dip
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectPreset("apparel");
                      onClose();
                    }}
                    className="flex items-start gap-2.5 p-3 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        Harborline Apparel
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        6 SKUs · 4 regions · November margin & volume slide
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <span className="font-semibold text-slate-900">
                    {pendingDataset.name}
                  </span>
                  <span className="text-slate-500 ml-2 font-mono tabular-nums">
                    {pendingDataset.rows.length.toLocaleString()} rows ·{" "}
                    {pendingDataset.headers.length} columns
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingDataset(null);
                    setMapping(null);
                  }}
                  className="text-blue-600 hover:underline font-medium cursor-pointer"
                >
                  Choose another file
                </button>
              </div>

              {mapping && (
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
                  ).map((f) => (
                    <label key={f.key} className="block">
                      <span className="block text-[11px] font-medium text-slate-600 mb-1">
                        {f.label}
                      </span>
                      <select
                        value={mapping[f.key]}
                        onChange={(e) =>
                          setMapping({ ...mapping, [f.key]: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                      >
                        <option value="">(None / Auto)</option>
                        {pendingDataset.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Clean & Diagnose Dataset
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
