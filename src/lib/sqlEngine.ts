import type { CleanSaleRecord } from "./salesEngine";

export interface SqlResult {
  columns: string[];
  rows: Record<string, string | number>[];
  executionMs: number;
  rowCount: number;
}

export interface SqlPreset {
  label: string;
  description: string;
  query: string;
}

export function getSqlPresets(targetMonth: string, baselineMonth: string): SqlPreset[] {
  return [
    {
      label: "Monthly Revenue Trend",
      description: "Aggregate total revenue, units, and average price by month",
      query: `SELECT month, COUNT(*) AS orders, SUM(units) AS total_units, AVG(unit_price) AS avg_price, SUM(revenue) AS total_revenue
FROM sales
GROUP BY month
ORDER BY month ASC`,
    },
    {
      label: `Target Month (${targetMonth}) by Product`,
      description: "Inspect revenue and unit volume per SKU in the selected drop month",
      query: `SELECT product, category, SUM(units) AS units_sold, AVG(unit_price) AS avg_price, SUM(revenue) AS revenue
FROM sales
WHERE month = '${targetMonth}'
GROUP BY product, category
ORDER BY revenue DESC`,
    },
    {
      label: `Baseline (${baselineMonth}) vs Target (${targetMonth}) by Region`,
      description: "Compare regional sales across the two diagnostic months",
      query: `SELECT region, month, SUM(units) AS units, SUM(revenue) AS revenue
FROM sales
WHERE month = '${baselineMonth}' OR month = '${targetMonth}'
GROUP BY region, month
ORDER BY region ASC, month ASC`,
    },
    {
      label: "Top 15 High-Value Transactions",
      description: "Inspect individual cleaned ledger records sorted by revenue",
      query: `SELECT order_id, date, product, region, units, unit_price, revenue
FROM sales
ORDER BY revenue DESC
LIMIT 15`,
    },
  ];
}

function getFieldValue(record: CleanSaleRecord, col: string): string | number {
  const c = col.toLowerCase();
  switch (c) {
    case "order_id":
      return record.orderId;
    case "date":
    case "order_date":
      return record.dateISO;
    case "month":
      return record.monthKey;
    case "product":
      return record.product;
    case "category":
      return record.category;
    case "region":
      return record.region;
    case "units":
      return record.units;
    case "unit_price":
      return record.unitPrice;
    case "revenue":
      return record.revenue;
    default:
      throw new Error(`Unknown column "${col}". Available columns: order_id, date, month, product, category, region, units, unit_price, revenue.`);
  }
}

function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" || ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (!inQuotes && ch === "(") {
      depth++;
      current += ch;
    } else if (!inQuotes && ch === ")") {
      depth--;
      current += ch;
    } else if (!inQuotes && depth === 0 && ch === ",") {
      parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function evaluateCondition(record: CleanSaleRecord, expr: string): boolean {
  const trimmed = expr.trim();
  if (!trimmed) return true;

  // Support OR at top level
  const orParts = trimmed.split(/\s+OR\s+/i);
  if (orParts.length > 1) {
    return orParts.some((p) => evaluateCondition(record, p));
  }

  // Support AND
  const andParts = trimmed.split(/\s+AND\s+/i);
  if (andParts.length > 1) {
    return andParts.every((p) => evaluateCondition(record, p));
  }

  const likeMatch = /^([a-z_]+)\s+LIKE\s+['"](.+)['"]$/i.exec(trimmed);
  if (likeMatch) {
    const val = String(getFieldValue(record, likeMatch[1])).toLowerCase();
    const pattern = likeMatch[2].toLowerCase().replace(/%/g, ".*");
    return new RegExp(`^${pattern}$`).test(val);
  }

  const compMatch = /^([a-z_]+)\s*(=|!=|<>|>=|<=|>|<)\s*(.+)$/i.exec(trimmed);
  if (!compMatch) {
    throw new Error(`Unsupported WHERE condition: "${trimmed}".`);
  }

  const [, col, op, rawLiteral] = compMatch;
  const fieldVal = getFieldValue(record, col);
  let literalStr = rawLiteral.trim();
  const isQuoted =
    (literalStr.startsWith("'") && literalStr.endsWith("'")) ||
    (literalStr.startsWith('"') && literalStr.endsWith('"'));
  if (isQuoted) {
    literalStr = literalStr.slice(1, -1);
  }

  const numField = typeof fieldVal === "number" ? fieldVal : Number(fieldVal);
  const numLit = Number(literalStr);
  const compareNumeric =
    typeof fieldVal === "number" && !isQuoted && !Number.isNaN(numLit);

  if (compareNumeric) {
    switch (op) {
      case "=":
        return numField === numLit;
      case "!=":
      case "<>":
        return numField !== numLit;
      case ">":
        return numField > numLit;
      case "<":
        return numField < numLit;
      case ">=":
        return numField >= numLit;
      case "<=":
        return numField <= numLit;
    }
  } else {
    const a = String(fieldVal).toLowerCase();
    const b = literalStr.toLowerCase();
    switch (op) {
      case "=":
        return a === b;
      case "!=":
      case "<>":
        return a !== b;
      case ">":
        return a > b;
      case "<":
        return a < b;
      case ">=":
        return a >= b;
      case "<=":
        return a <= b;
    }
  }
  return false;
}

interface SelectSpec {
  expr: string;
  alias: string;
  agg?: "SUM" | "COUNT" | "AVG" | "MIN" | "MAX";
  col: string;
}

function parseSelectSpec(raw: string): SelectSpec {
  const aliasMatch = /^(.+?)\s+AS\s+([a-z_][a-z0-9_]*)$/i.exec(raw.trim());
  const expr = aliasMatch ? aliasMatch[1].trim() : raw.trim();
  const explicitAlias = aliasMatch ? aliasMatch[2].trim() : null;

  const aggMatch = /^(SUM|COUNT|AVG|MIN|MAX)\s*\(\s*([a-z_*]+)\s*\)$/i.exec(expr);
  if (aggMatch) {
    const agg = aggMatch[1].toUpperCase() as NonNullable<SelectSpec["agg"]>;
    const col = aggMatch[2].trim();
    return {
      expr,
      alias: explicitAlias ?? `${agg.toLowerCase()}_${col === "*" ? "rows" : col}`,
      agg,
      col,
    };
  }

  return {
    expr,
    alias: explicitAlias ?? expr.toLowerCase(),
    col: expr.toLowerCase(),
  };
}

export function executeSalesSql(records: CleanSaleRecord[], sql: string): SqlResult {
  const start = performance.now();
  const normalized = sql.trim().replace(/;+$/, "").replace(/\s+/g, " ");

  const regex =
    /^SELECT\s+(.+?)\s+FROM\s+sales(?:\s+WHERE\s+(.+?))?(?:\s+GROUP\s+BY\s+(.+?))?(?:\s+ORDER\s+BY\s+(.+?))?(?:\s+LIMIT\s+(\d+))?$/i;

  const match = regex.exec(normalized);
  if (!match) {
    throw new Error(
      "Query must follow: SELECT ... FROM sales [WHERE ...] [GROUP BY ...] [ORDER BY ...] [LIMIT N]"
    );
  }

  const [, selectClause, whereClause, groupClause, orderClause, limitClause] = match;

  // 1. WHERE filter
  const filtered = whereClause
    ? records.filter((r) => evaluateCondition(r, whereClause))
    : records;

  // 2. Parse SELECT columns
  const rawCols =
    selectClause.trim() === "*"
      ? ["order_id", "date", "month", "product", "category", "region", "units", "unit_price", "revenue"]
      : splitTopLevelCommas(selectClause);

  const selectSpecs = rawCols.map(parseSelectSpec);
  const hasAggregates = selectSpecs.some((s) => Boolean(s.agg));

  let resultRows: Record<string, string | number>[] = [];

  if (groupClause || hasAggregates) {
    const groupCols = groupClause
      ? groupClause.split(",").map((c) => c.trim().toLowerCase())
      : [];

    const groups = new Map<string, CleanSaleRecord[]>();
    for (const r of filtered) {
      const key =
        groupCols.length > 0
          ? groupCols.map((gc) => String(getFieldValue(r, gc))).join("|||")
          : "__ALL__";
      const arr = groups.get(key) ?? [];
      arr.push(r);
      groups.set(key, arr);
    }

    for (const groupRecords of groups.values()) {
      const outRow: Record<string, string | number> = {};
      for (const spec of selectSpecs) {
        if (!spec.agg) {
          outRow[spec.alias] = getFieldValue(groupRecords[0], spec.col);
        } else if (spec.agg === "COUNT") {
          outRow[spec.alias] = groupRecords.length;
        } else {
          const vals = groupRecords.map((r) => {
            const v = getFieldValue(r, spec.col);
            if (typeof v !== "number") {
              throw new Error(`Aggregate ${spec.agg}(${spec.col}) requires a numeric column.`);
            }
            return v;
          });
          if (spec.agg === "SUM") {
            outRow[spec.alias] = Number(vals.reduce((a, b) => a + b, 0).toFixed(2));
          } else if (spec.agg === "AVG") {
            outRow[spec.alias] = Number(
              (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)
            );
          } else if (spec.agg === "MIN") {
            outRow[spec.alias] = Math.min(...vals);
          } else if (spec.agg === "MAX") {
            outRow[spec.alias] = Math.max(...vals);
          }
        }
      }
      resultRows.push(outRow);
    }
  } else {
    resultRows = filtered.map((r) => {
      const outRow: Record<string, string | number> = {};
      for (const spec of selectSpecs) {
        outRow[spec.alias] = getFieldValue(r, spec.col);
      }
      return outRow;
    });
  }

  // 3. ORDER BY
  if (orderClause) {
    const orderTerms = orderClause.split(",").map((term) => {
      const parts = term.trim().split(/\s+/);
      return {
        col: parts[0].toLowerCase(),
        dir: parts[1]?.toUpperCase() === "DESC" ? -1 : 1,
      };
    });

    resultRows.sort((a, b) => {
      for (const term of orderTerms) {
        const av = a[term.col];
        const bv = b[term.col];
        if (av === bv) continue;
        if (typeof av === "number" && typeof bv === "number") {
          return (av - bv) * term.dir;
        }
        return String(av ?? "").localeCompare(String(bv ?? "")) * term.dir;
      }
      return 0;
    });
  }

  // 4. LIMIT
  if (limitClause) {
    const lim = Math.max(0, Number(limitClause));
    resultRows = resultRows.slice(0, lim);
  }

  const columns = selectSpecs.map((s) => s.alias);
  const executionMs = Number((performance.now() - start).toFixed(2));

  return {
    columns,
    rows: resultRows,
    executionMs,
    rowCount: resultRows.length,
  };
}
