import * as XLSX from "xlsx";

export interface RawDataset {
  name: string;
  headers: string[];
  rows: Record<string, unknown>[];
}

export interface ColumnMapping {
  date: string;
  product: string;
  category: string;
  region: string;
  revenue: string;
  units: string;
  unitPrice: string;
  orderId: string;
}

export interface CleanSaleRecord {
  id: string;
  orderId: string;
  dateISO: string;
  monthKey: string;
  monthLabel: string;
  product: string;
  category: string;
  region: string;
  units: number;
  revenue: number;
  unitPrice: number;
}

export interface DuplicateSample {
  rowIndex: number;
  orderId: string;
  dateISO: string;
  product: string;
  region: string;
  revenue: number;
}

export interface MissingFieldStat {
  field: string;
  columnName: string;
  missingCount: number;
  actionTaken: string;
}

export interface DataHygieneReport {
  datasetName: string;
  rawRowCount: number;
  cleanedRowCount: number;
  duplicatesRemoved: number;
  invalidDateRowsDropped: number;
  invalidRevenueRowsDropped: number;
  imputedCellsCount: number;
  missingByField: MissingFieldStat[];
  duplicateSamples: DuplicateSample[];
  cleaningSteps: { step: string; detail: string; count: number }[];
}

export interface MonthlyMetric {
  monthKey: string;
  monthLabel: string;
  revenue: number;
  units: number;
  orders: number;
  avgPrice: number;
  momDeltaDollar: number | null;
  momDeltaPct: number | null;
}

export interface AttributionRow {
  name: string;
  secondary?: string;
  baselineRevenue: number;
  targetRevenue: number;
  deltaDollar: number;
  deltaPct: number | null;
  baselineUnits: number;
  targetUnits: number;
  unitsDelta: number;
  baselineAvgPrice: number;
  targetAvgPrice: number;
  shareOfDropPct: number;
}

export interface HotspotCell {
  product: string;
  category: string;
  region: string;
  baselineRevenue: number;
  targetRevenue: number;
  deltaDollar: number;
  deltaPct: number | null;
  unitsDelta: number;
  shareOfDropPct: number;
}

export interface WaterfallStep {
  label: string;
  value: number;
  start: number;
  end: number;
  kind: "baseline" | "negative" | "positive" | "target";
}

export interface DropDiagnostics {
  baselineMonth: string;
  baselineLabel: string;
  targetMonth: string;
  targetLabel: string;
  baselineRevenue: number;
  targetRevenue: number;
  totalDeltaDollar: number;
  totalDeltaPct: number;
  baselineUnits: number;
  targetUnits: number;
  unitsDelta: number;
  unitsDeltaPct: number;
  baselineAvgPrice: number;
  targetAvgPrice: number;
  priceDeltaDollar: number;
  priceDeltaPct: number;
  volumeEffectDollar: number;
  priceMixEffectDollar: number;
  monthlySeries: MonthlyMetric[];
  productBreakdown: AttributionRow[];
  categoryBreakdown: AttributionRow[];
  regionBreakdown: AttributionRow[];
  topHotspots: HotspotCell[];
  waterfallSteps: WaterfallStep[];
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-");
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return monthKey;
  return `${MONTH_NAMES[idx]} ${y}`;
}

export async function parseSpreadsheetFile(file: File): Promise<RawDataset> {
  const buffer = await file.arrayBuffer();
  const workbook = file.name.toLowerCase().endsWith(".csv")
    ? XLSX.read(await file.text(), { type: "string", raw: true })
    : XLSX.read(buffer, { type: "array", cellDates: true });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    throw new Error("The uploaded file contains no readable sheets.");
  }
  const sheet = workbook.Sheets[firstSheet];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: true,
  });

  if (rows.length === 0) {
    throw new Error("The uploaded spreadsheet has no data rows.");
  }

  const headerSet = new Set<string>();
  for (const row of rows.slice(0, 25)) {
    Object.keys(row).forEach((k) => headerSet.add(k));
  }

  return {
    name: file.name,
    headers: Array.from(headerSet),
    rows,
  };
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function inferColumnMapping(headers: string[]): ColumnMapping {
  const findMatch = (candidates: string[]): string => {
    const normalized = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }));
    for (const cand of candidates) {
      const exact = normalized.find((n) => n.norm === cand);
      if (exact) return exact.raw;
    }
    for (const cand of candidates) {
      const partial = normalized.find((n) => n.norm.includes(cand));
      if (partial) return partial.raw;
    }
    return "";
  };

  return {
    date: findMatch(["orderdate", "date", "saledate", "transactiondate", "invoicedate", "month", "period"]),
    product: findMatch(["product", "productname", "item", "itemname", "sku", "skuname", "description"]),
    category: findMatch(["category", "productcategory", "department", "dept", "segment", "productline"]),
    region: findMatch(["region", "territory", "store", "location", "market", "area", "country", "state"]),
    revenue: findMatch(["revenue", "sales", "totalsales", "netsales", "grosssales", "amount", "total", "salesamount"]),
    units: findMatch(["units", "quantity", "qty", "unitssold", "volume", "orderqty"]),
    unitPrice: findMatch(["unitprice", "price", "sellingprice", "rate", "itemprice"]),
    orderId: findMatch(["orderid", "transactionid", "invoiceno", "invoice", "id"]),
  };
}

// If any date has a second part above 12 (like 10-25-2026), the column is MM-DD.
// Otherwise we assume the Indian DD-MM format.
function isMonthFirst(values: unknown[]): boolean {
  return values.some((v) => {
    const match = /^\d{1,2}[-/](\d{1,2})[-/]\d{4}$/.exec(String(v).trim());
    return match !== null && Number(match[1]) > 12;
  });
}

function parseDateToISO(val: unknown, monthFirst = false): string | null {
  if (val === null || val === undefined || val === "") return null;

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  if (typeof val === "number" && val > 20000 && val < 80000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
    }
  }

  const str = String(val).trim();
  if (!str) return null;

  const isoMatch = /^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?/.exec(str);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = isoMatch[3] ? Number(isoMatch[3]) : 1;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  const localMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(str);
  if (localMatch) {
    const first = Number(localMatch[1]);
    const second = Number(localMatch[2]);
    const y = Number(localMatch[3]);
    const d = monthFirst ? second : first;
    const m = monthFirst ? first : second;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    return null;
  }

  const dObj = new Date(str);
  if (!Number.isNaN(dObj.getTime()) && dObj.getFullYear() >= 1990 && dObj.getFullYear() <= 2100) {
    const y = dObj.getFullYear();
    const m = String(dObj.getMonth() + 1).padStart(2, "0");
    const d = String(dObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  return null;
}

function parseNumeric(val: unknown): number | null {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === "string") {
    const cleaned = val.replace(/₹|Rs\.?|INR|[$,\s]/gi, "").trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function isMissingCell(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === "string") {
    const t = val.trim().toLowerCase();
    return t === "" || t === "null" || t === "na" || t === "n/a" || t === "nan" || t === "-";
  }
  return false;
}

export function cleanSalesDataset(
  dataset: RawDataset,
  mapping: ColumnMapping
): { records: CleanSaleRecord[]; hygiene: DataHygieneReport } {
  const missingCounts: Record<string, number> = {
    date: 0,
    product: 0,
    category: 0,
    region: 0,
    revenue: 0,
    units: 0,
  };

  let invalidDateRowsDropped = 0;
  let invalidRevenueRowsDropped = 0;
  let imputedCellsCount = 0;
  let duplicatesRemoved = 0;

  const seenKeys = new Set<string>();
  const duplicateSamples: DuplicateSample[] = [];
  const cleanedRecords: CleanSaleRecord[] = [];

  const monthFirst = isMonthFirst(dataset.rows.map((r) => r[mapping.date]));

  dataset.rows.forEach((row, idx) => {
    const rawDate = mapping.date ? row[mapping.date] : "";
    const rawProduct = mapping.product ? row[mapping.product] : "";
    const rawCategory = mapping.category ? row[mapping.category] : "";
    const rawRegion = mapping.region ? row[mapping.region] : "";
    const rawRevenue = mapping.revenue ? row[mapping.revenue] : "";
    const rawUnits = mapping.units ? row[mapping.units] : "";
    const rawUnitPrice = mapping.unitPrice ? row[mapping.unitPrice] : "";
    const rawOrderId = mapping.orderId ? row[mapping.orderId] : "";

    if (mapping.date && isMissingCell(rawDate)) missingCounts.date++;
    if (mapping.product && isMissingCell(rawProduct)) missingCounts.product++;
    if (mapping.category && isMissingCell(rawCategory)) missingCounts.category++;
    if (mapping.region && isMissingCell(rawRegion)) missingCounts.region++;
    if (mapping.revenue && isMissingCell(rawRevenue)) missingCounts.revenue++;
    if (mapping.units && isMissingCell(rawUnits)) missingCounts.units++;

    const dateISO = parseDateToISO(rawDate, monthFirst);
    if (!dateISO) {
      invalidDateRowsDropped++;
      return;
    }

    let unitsVal = parseNumeric(rawUnits);
    let revenueVal = parseNumeric(rawRevenue);
    const unitPriceVal = parseNumeric(rawUnitPrice);

    if (unitsVal === null || unitsVal <= 0) {
      if (revenueVal !== null && revenueVal > 0 && unitPriceVal !== null && unitPriceVal > 0) {
        unitsVal = Math.max(1, Math.round(revenueVal / unitPriceVal));
        imputedCellsCount++;
      } else if (revenueVal !== null && revenueVal > 0 && !mapping.units) {
        unitsVal = 1;
      } else if (revenueVal !== null && revenueVal > 0) {
        unitsVal = 1;
        imputedCellsCount++;
      } else {
        invalidRevenueRowsDropped++;
        return;
      }
    }

    if (revenueVal === null) {
      if (unitPriceVal !== null && unitPriceVal > 0) {
        revenueVal = Number((unitsVal * unitPriceVal).toFixed(2));
        imputedCellsCount++;
      } else {
        invalidRevenueRowsDropped++;
        return;
      }
    }

    if (revenueVal < 0) {
      invalidRevenueRowsDropped++;
      return;
    }

    let product = isMissingCell(rawProduct) ? "Unknown SKU" : String(rawProduct).trim();
    if (isMissingCell(rawProduct) && mapping.product) {
      imputedCellsCount++;
    }

    let category = isMissingCell(rawCategory) ? "Uncategorized" : String(rawCategory).trim();
    if (isMissingCell(rawCategory) && mapping.category) {
      imputedCellsCount++;
    }

    let region = isMissingCell(rawRegion) ? "Unspecified Region" : String(rawRegion).trim();
    if (isMissingCell(rawRegion) && mapping.region) {
      imputedCellsCount++;
    }

    const orderId = isMissingCell(rawOrderId) ? `ROW-${idx + 1}` : String(rawOrderId).trim();

    const dedupeKey = mapping.orderId && !isMissingCell(rawOrderId)
      ? `${orderId}|${dateISO}|${product}|${revenueVal.toFixed(2)}`
      : `${dateISO}|${product}|${region}|${unitsVal}|${revenueVal.toFixed(2)}`;

    // Without an Order ID we cannot tell a duplicate from a repeat sale, so keep it.
    const hasOrderId = Boolean(mapping.orderId) && !isMissingCell(rawOrderId);

    if (hasOrderId && seenKeys.has(dedupeKey)) {
      duplicatesRemoved++;
      if (duplicateSamples.length < 8) {
        duplicateSamples.push({
          rowIndex: idx + 1,
          orderId,
          dateISO,
          product,
          region,
          revenue: revenueVal,
        });
      }
      return;
    }
    seenKeys.add(dedupeKey);

    const monthKey = dateISO.slice(0, 7);
    const computedUnitPrice = unitsVal > 0 ? revenueVal / unitsVal : revenueVal;

    cleanedRecords.push({
      id: `rec-${cleanedRecords.length + 1}`,
      orderId,
      dateISO,
      monthKey,
      monthLabel: formatMonthLabel(monthKey),
      product,
      category,
      region,
      units: unitsVal,
      revenue: Number(revenueVal.toFixed(2)),
      unitPrice: Number(computedUnitPrice.toFixed(2)),
    });
  });

  const missingByField: MissingFieldStat[] = [
    {
      field: "Date",
      columnName: mapping.date || "—",
      missingCount: missingCounts.date,
      actionTaken: invalidDateRowsDropped > 0 ? `${invalidDateRowsDropped} invalid/null date rows removed` : "Validated ISO-8601 dates",
    },
    {
      field: "Product / SKU",
      columnName: mapping.product || "—",
      missingCount: missingCounts.product,
      actionTaken: missingCounts.product > 0 ? "Imputed as 'Unknown SKU'" : "Complete",
    },
    {
      field: "Category",
      columnName: mapping.category || "—",
      missingCount: missingCounts.category,
      actionTaken: missingCounts.category > 0 ? "Imputed as 'Uncategorized'" : mapping.category ? "Complete" : "Defaulted",
    },
    {
      field: "Region",
      columnName: mapping.region || "—",
      missingCount: missingCounts.region,
      actionTaken: missingCounts.region > 0 ? "Imputed as 'Unspecified Region'" : mapping.region ? "Complete" : "Defaulted",
    },
    {
      field: "Revenue",
      columnName: mapping.revenue || "—",
      missingCount: missingCounts.revenue,
      actionTaken:
        missingCounts.revenue > 0 || invalidRevenueRowsDropped > 0
          ? "Recovered from Units x Price or dropped invalid rows"
          : "Complete",
    },
    {
      field: "Units",
      columnName: mapping.units || "—",
      missingCount: missingCounts.units,
      actionTaken: missingCounts.units > 0 ? "Imputed via Revenue / Price or defaulted to 1" : mapping.units ? "Complete" : "Defaulted to 1",
    },
  ];

  const cleaningSteps = [
    {
      step: "Deduplication",
      detail: "Removed exact duplicate transactions by Order ID, Date, Product, and Amount.",
      count: duplicatesRemoved,
    },
    {
      step: "Date Standardization",
      detail: "Parsed mixed date formats into ISO YYYY-MM-DD and dropped unparseable timestamps.",
      count: invalidDateRowsDropped,
    },
    {
      step: "Numeric & Return Validation",
      detail: "Removed negative/corrupted revenue rows and coerced currency strings.",
      count: invalidRevenueRowsDropped,
    },
    {
      step: "Null Imputation",
      detail: "Filled missing categorical labels and recovered computable revenue/unit fields.",
      count: imputedCellsCount,
    },
  ];

  return {
    records: cleanedRecords,
    hygiene: {
      datasetName: dataset.name,
      rawRowCount: dataset.rows.length,
      cleanedRowCount: cleanedRecords.length,
      duplicatesRemoved,
      invalidDateRowsDropped,
      invalidRevenueRowsDropped,
      imputedCellsCount,
      missingByField,
      duplicateSamples,
      cleaningSteps,
    },
  };
}

export function buildMonthlySeries(records: CleanSaleRecord[]): MonthlyMetric[] {
  const byMonth = new Map<string, { revenue: number; units: number; orders: number }>();

  for (const r of records) {
    const existing = byMonth.get(r.monthKey) ?? { revenue: 0, units: 0, orders: 0 };
    existing.revenue += r.revenue;
    existing.units += r.units;
    existing.orders += 1;
    byMonth.set(r.monthKey, existing);
  }

  const sortedKeys = Array.from(byMonth.keys()).sort();
  const series: MonthlyMetric[] = [];

  for (let i = 0; i < sortedKeys.length; i++) {
    const key = sortedKeys[i];
    const agg = byMonth.get(key)!;
    const prev = i > 0 ? series[i - 1] : null;
    const momDeltaDollar = prev ? Number((agg.revenue - prev.revenue).toFixed(2)) : null;
    const momDeltaPct =
      prev && prev.revenue > 0
        ? Number((((agg.revenue - prev.revenue) / prev.revenue) * 100).toFixed(2))
        : null;

    series.push({
      monthKey: key,
      monthLabel: formatMonthLabel(key),
      revenue: Number(agg.revenue.toFixed(2)),
      units: agg.units,
      orders: agg.orders,
      avgPrice: agg.units > 0 ? Number((agg.revenue / agg.units).toFixed(2)) : 0,
      momDeltaDollar,
      momDeltaPct,
    });
  }

  return series;
}

export function detectSharpestDropPair(series: MonthlyMetric[]): {
  baselineMonth: string;
  targetMonth: string;
} {
  if (series.length < 2) {
    const only = series[0]?.monthKey ?? "";
    return { baselineMonth: only, targetMonth: only };
  }

  let worstIdx = 1;
  let worstDelta = Infinity;

  for (let i = 1; i < series.length; i++) {
    const delta = series[i].momDeltaDollar ?? 0;
    if (delta < worstDelta) {
      worstDelta = delta;
      worstIdx = i;
    }
  }

  return {
    baselineMonth: series[worstIdx - 1].monthKey,
    targetMonth: series[worstIdx].monthKey,
  };
}

function aggregateByDimension(
  baselineRecords: CleanSaleRecord[],
  targetRecords: CleanSaleRecord[],
  keyFn: (r: CleanSaleRecord) => string,
  secondaryFn: ((r: CleanSaleRecord) => string) | undefined,
  totalDeltaDollar: number
): AttributionRow[] {
  const map = new Map<
    string,
    {
      secondary?: string;
      bRev: number;
      tRev: number;
      bUnits: number;
      tUnits: number;
    }
  >();

  for (const r of baselineRecords) {
    const key = keyFn(r);
    const entry = map.get(key) ?? {
      secondary: secondaryFn ? secondaryFn(r) : undefined,
      bRev: 0,
      tRev: 0,
      bUnits: 0,
      tUnits: 0,
    };
    entry.bRev += r.revenue;
    entry.bUnits += r.units;
    map.set(key, entry);
  }

  for (const r of targetRecords) {
    const key = keyFn(r);
    const entry = map.get(key) ?? {
      secondary: secondaryFn ? secondaryFn(r) : undefined,
      bRev: 0,
      tRev: 0,
      bUnits: 0,
      tUnits: 0,
    };
    entry.tRev += r.revenue;
    entry.tUnits += r.units;
    map.set(key, entry);
  }

  const rows: AttributionRow[] = [];
  for (const [name, v] of map.entries()) {
    const deltaDollar = Number((v.tRev - v.bRev).toFixed(2));
    const deltaPct =
      v.bRev > 0 ? Number((((v.tRev - v.bRev) / v.bRev) * 100).toFixed(1)) : null;
    const shareOfDropPct =
      totalDeltaDollar < 0 && deltaDollar < 0
        ? Number(((deltaDollar / totalDeltaDollar) * 100).toFixed(1))
        : 0;

    rows.push({
      name,
      secondary: v.secondary,
      baselineRevenue: Number(v.bRev.toFixed(2)),
      targetRevenue: Number(v.tRev.toFixed(2)),
      deltaDollar,
      deltaPct,
      baselineUnits: v.bUnits,
      targetUnits: v.tUnits,
      unitsDelta: v.tUnits - v.bUnits,
      baselineAvgPrice: v.bUnits > 0 ? Number((v.bRev / v.bUnits).toFixed(2)) : 0,
      targetAvgPrice: v.tUnits > 0 ? Number((v.tRev / v.tUnits).toFixed(2)) : 0,
      shareOfDropPct,
    });
  }

  return rows.sort((a, b) => a.deltaDollar - b.deltaDollar);
}

export function computeDropDiagnostics(
  records: CleanSaleRecord[],
  baselineMonth: string,
  targetMonth: string
): DropDiagnostics {
  const monthlySeries = buildMonthlySeries(records);
  const baselineRecords = records.filter((r) => r.monthKey === baselineMonth);
  const targetRecords = records.filter((r) => r.monthKey === targetMonth);

  const baselineRevenue = Number(
    baselineRecords.reduce((acc, r) => acc + r.revenue, 0).toFixed(2)
  );
  const targetRevenue = Number(
    targetRecords.reduce((acc, r) => acc + r.revenue, 0).toFixed(2)
  );
  const totalDeltaDollar = Number((targetRevenue - baselineRevenue).toFixed(2));
  const totalDeltaPct =
    baselineRevenue > 0
      ? Number(((totalDeltaDollar / baselineRevenue) * 100).toFixed(2))
      : 0;

  const baselineUnits = baselineRecords.reduce((acc, r) => acc + r.units, 0);
  const targetUnits = targetRecords.reduce((acc, r) => acc + r.units, 0);
  const unitsDelta = targetUnits - baselineUnits;
  const unitsDeltaPct =
    baselineUnits > 0
      ? Number(((unitsDelta / baselineUnits) * 100).toFixed(2))
      : 0;

  const baselineAvgPrice =
    baselineUnits > 0 ? Number((baselineRevenue / baselineUnits).toFixed(2)) : 0;
  const targetAvgPrice =
    targetUnits > 0 ? Number((targetRevenue / targetUnits).toFixed(2)) : 0;
  const priceDeltaDollar = Number((targetAvgPrice - baselineAvgPrice).toFixed(2));
  const priceDeltaPct =
    baselineAvgPrice > 0
      ? Number(((priceDeltaDollar / baselineAvgPrice) * 100).toFixed(2))
      : 0;

  // Exact variance identity: (Q1 - Q0) * P0 + (P1 - P0) * Q1 = R1 - R0
  const exactBaselineAsp = baselineUnits > 0 ? baselineRevenue / baselineUnits : 0;
  const exactTargetAsp = targetUnits > 0 ? targetRevenue / targetUnits : 0;
  const volumeEffectDollar = Number(
    ((targetUnits - baselineUnits) * exactBaselineAsp).toFixed(2)
  );
  const priceMixEffectDollar = Number(
    ((exactTargetAsp - exactBaselineAsp) * targetUnits).toFixed(2)
  );

  const productBreakdown = aggregateByDimension(
    baselineRecords,
    targetRecords,
    (r) => r.product,
    (r) => r.category,
    totalDeltaDollar
  );

  const categoryBreakdown = aggregateByDimension(
    baselineRecords,
    targetRecords,
    (r) => r.category,
    undefined,
    totalDeltaDollar
  );

  const regionBreakdown = aggregateByDimension(
    baselineRecords,
    targetRecords,
    (r) => r.region,
    undefined,
    totalDeltaDollar
  );

  // Product x Region hotspots
  const hotspotMap = new Map<
    string,
    { product: string; category: string; region: string; bRev: number; tRev: number; bU: number; tU: number }
  >();
  for (const r of baselineRecords) {
    const k = `${r.product}|||${r.region}`;
    const cell = hotspotMap.get(k) ?? {
      product: r.product,
      category: r.category,
      region: r.region,
      bRev: 0,
      tRev: 0,
      bU: 0,
      tU: 0,
    };
    cell.bRev += r.revenue;
    cell.bU += r.units;
    hotspotMap.set(k, cell);
  }
  for (const r of targetRecords) {
    const k = `${r.product}|||${r.region}`;
    const cell = hotspotMap.get(k) ?? {
      product: r.product,
      category: r.category,
      region: r.region,
      bRev: 0,
      tRev: 0,
      bU: 0,
      tU: 0,
    };
    cell.tRev += r.revenue;
    cell.tU += r.units;
    hotspotMap.set(k, cell);
  }

  const topHotspots: HotspotCell[] = Array.from(hotspotMap.values())
    .map((c) => {
      const deltaDollar = Number((c.tRev - c.bRev).toFixed(2));
      const deltaPct = c.bRev > 0 ? Number(((deltaDollar / c.bRev) * 100).toFixed(1)) : null;
      const shareOfDropPct =
        totalDeltaDollar < 0 && deltaDollar < 0
          ? Number(((deltaDollar / totalDeltaDollar) * 100).toFixed(1))
          : 0;
      return {
        product: c.product,
        category: c.category,
        region: c.region,
        baselineRevenue: Number(c.bRev.toFixed(2)),
        targetRevenue: Number(c.tRev.toFixed(2)),
        deltaDollar,
        deltaPct,
        unitsDelta: c.tU - c.bU,
        shareOfDropPct,
      };
    })
    .sort((a, b) => a.deltaDollar - b.deltaDollar)
    .slice(0, 10);

  // Build Waterfall Bridge (Baseline -> Top 4 Drivers -> Other Net -> Target)
  const waterfallSteps: WaterfallStep[] = [
    {
      label: formatMonthLabel(baselineMonth),
      value: baselineRevenue,
      start: 0,
      end: baselineRevenue,
      kind: "baseline",
    },
  ];

  let running = baselineRevenue;
  const topDrivers = productBreakdown.slice(0, 4);
  const topDriverNames = new Set(topDrivers.map((d) => d.name));

  for (const drv of topDrivers) {
    const next = running + drv.deltaDollar;
    waterfallSteps.push({
      label: drv.name.length > 18 ? `${drv.name.slice(0, 16)}…` : drv.name,
      value: drv.deltaDollar,
      start: running,
      end: next,
      kind: drv.deltaDollar < 0 ? "negative" : "positive",
    });
    running = next;
  }

  const otherDelta = Number(
    productBreakdown
      .filter((p) => !topDriverNames.has(p.name))
      .reduce((acc, p) => acc + p.deltaDollar, 0)
      .toFixed(2)
  );

  if (Math.abs(otherDelta) > 0.01) {
    const next = running + otherDelta;
    waterfallSteps.push({
      label: "All Other SKUs",
      value: otherDelta,
      start: running,
      end: next,
      kind: otherDelta < 0 ? "negative" : "positive",
    });
    running = next;
  }

  waterfallSteps.push({
    label: formatMonthLabel(targetMonth),
    value: targetRevenue,
    start: 0,
    end: targetRevenue,
    kind: "target",
  });

  return {
    baselineMonth,
    baselineLabel: formatMonthLabel(baselineMonth),
    targetMonth,
    targetLabel: formatMonthLabel(targetMonth),
    baselineRevenue,
    targetRevenue,
    totalDeltaDollar,
    totalDeltaPct,
    baselineUnits,
    targetUnits,
    unitsDelta,
    unitsDeltaPct,
    baselineAvgPrice,
    targetAvgPrice,
    priceDeltaDollar,
    priceDeltaPct,
    volumeEffectDollar,
    priceMixEffectDollar,
    monthlySeries,
    productBreakdown,
    categoryBreakdown,
    regionBreakdown,
    topHotspots,
    waterfallSteps,
  };
}

export function buildAIContextPayload(
  diagnostics: DropDiagnostics,
  hygiene: DataHygieneReport
): Record<string, unknown> {
  return {
    dataset: hygiene.datasetName,
    dataHygiene: {
      rawRows: hygiene.rawRowCount,
      cleanedRows: hygiene.cleanedRowCount,
      duplicatesRemoved: hygiene.duplicatesRemoved,
      invalidDatesDropped: hygiene.invalidDateRowsDropped,
      invalidRevenueDropped: hygiene.invalidRevenueRowsDropped,
      imputedCells: hygiene.imputedCellsCount,
    },
    comparisonPeriod: {
      baseline: diagnostics.baselineLabel,
      target: diagnostics.targetLabel,
      baselineRevenue: diagnostics.baselineRevenue,
      targetRevenue: diagnostics.targetRevenue,
      totalDeltaDollar: diagnostics.totalDeltaDollar,
      totalDeltaPct: diagnostics.totalDeltaPct,
      baselineUnits: diagnostics.baselineUnits,
      targetUnits: diagnostics.targetUnits,
      unitsDelta: diagnostics.unitsDelta,
      unitsDeltaPct: diagnostics.unitsDeltaPct,
      baselineAvgPrice: diagnostics.baselineAvgPrice,
      targetAvgPrice: diagnostics.targetAvgPrice,
      priceDeltaPct: diagnostics.priceDeltaPct,
    },
    priceVolumeMix: {
      volumeEffectDollar: diagnostics.volumeEffectDollar,
      priceMixEffectDollar: diagnostics.priceMixEffectDollar,
    },
    monthlyTrend: diagnostics.monthlySeries.map((m) => ({
      month: m.monthLabel,
      revenue: m.revenue,
      units: m.units,
      momDeltaDollar: m.momDeltaDollar,
      momDeltaPct: m.momDeltaPct,
    })),
    topDropProducts: diagnostics.productBreakdown.slice(0, 6).map((p) => ({
      product: p.name,
      category: p.secondary,
      baselineRevenue: p.baselineRevenue,
      targetRevenue: p.targetRevenue,
      deltaDollar: p.deltaDollar,
      deltaPct: p.deltaPct,
      unitsDelta: p.unitsDelta,
      baselineAvgPrice: p.baselineAvgPrice,
      targetAvgPrice: p.targetAvgPrice,
      shareOfDropPct: p.shareOfDropPct,
    })),
    regionImpact: diagnostics.regionBreakdown.map((r) => ({
      region: r.name,
      baselineRevenue: r.baselineRevenue,
      targetRevenue: r.targetRevenue,
      deltaDollar: r.deltaDollar,
      deltaPct: r.deltaPct,
      shareOfDropPct: r.shareOfDropPct,
    })),
    categoryImpact: diagnostics.categoryBreakdown.map((c) => ({
      category: c.name,
      baselineRevenue: c.baselineRevenue,
      targetRevenue: c.targetRevenue,
      deltaDollar: c.deltaDollar,
      deltaPct: c.deltaPct,
      shareOfDropPct: c.shareOfDropPct,
    })),
    topHotspots: diagnostics.topHotspots.slice(0, 5),
  };
}

export function exportCleanedCsv(records: CleanSaleRecord[]): string {
  const header = "order_id,date,month,product,category,region,units,unit_price,revenue";
  const lines = records.map((r) => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    return [
      esc(r.orderId),
      r.dateISO,
      r.monthKey,
      esc(r.product),
      esc(r.category),
      esc(r.region),
      r.units,
      r.unitPrice.toFixed(2),
      r.revenue.toFixed(2),
    ].join(",");
  });
  return [header, ...lines].join("\n");
}
