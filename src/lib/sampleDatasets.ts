import type { RawDataset } from "./salesEngine";

interface SkuSpec {
  product: string;
  category: string;
  basePrice: number;
  baseMonthlyUnits: number;
}

const REGIONS = ["Northeast", "Midwest", "South", "West"];

function deterministicNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function getOmniRetailSampleDataset(): RawDataset {
  const skus: SkuSpec[] = [
    { product: "AeroBrew Espresso Pro", category: "Kitchen Appliances", basePrice: 420, baseMonthlyUnits: 195 },
    { product: "Nordic Air Purifier X2", category: "Home Climate", basePrice: 280, baseMonthlyUnits: 240 },
    { product: "SmartHome Hub v3", category: "Connected Living", basePrice: 165, baseMonthlyUnits: 310 },
    { product: "Lumina Desk Lamp", category: "Lighting", basePrice: 95, baseMonthlyUnits: 290 },
    { product: "Velo Cordless Vacuum", category: "Floorcare", basePrice: 340, baseMonthlyUnits: 160 },
    { product: "ThermoKettle Glass", category: "Kitchen Appliances", basePrice: 82, baseMonthlyUnits: 320 },
    { product: "Acoustic Soundbar S4", category: "Home Audio", basePrice: 260, baseMonthlyUnits: 145 },
    { product: "Breeze Tower Fan", category: "Home Climate", basePrice: 120, baseMonthlyUnits: 185 },
  ];

  const months = [
    { month: "2025-05", factor: 0.92 },
    { month: "2025-06", factor: 0.96 },
    { month: "2025-07", factor: 1.01 },
    { month: "2025-08", factor: 1.04 },
    { month: "2025-09", factor: 1.08 },
    { month: "2025-10", factor: 1.06 }, // Will receive targeted drops below!
    { month: "2025-11", factor: 1.12 },
    { month: "2025-12", factor: 1.24 },
  ];

  const rows: Record<string, unknown>[] = [];
  let orderCounter = 10400;

  months.forEach((mSpec, mIdx) => {
    skus.forEach((sku, sIdx) => {
      REGIONS.forEach((region, rIdx) => {
        const seed = (mIdx + 1) * 100 + (sIdx + 1) * 17 + (rIdx + 1) * 7;
        const jitter = 0.92 + deterministicNoise(seed) * 0.16;
        const regionWeight =
          region === "Northeast" ? 0.31 : region === "West" ? 0.27 : region === "Midwest" ? 0.22 : 0.20;

        let units = Math.max(4, Math.round(sku.baseMonthlyUnits * regionWeight * mSpec.factor * jitter));
        let unitPrice = sku.basePrice;

        // Sharp, realistic October 2025 anomaly:
        // 1. AeroBrew Espresso Pro stockout in Northeast & Midwest (-76% volume)
        if (mSpec.month === "2025-10" && sku.product === "AeroBrew Espresso Pro") {
          if (region === "Northeast" || region === "Midwest") {
            units = Math.max(3, Math.round(units * 0.22));
          } else {
            units = Math.max(4, Math.round(units * 0.65));
          }
        }

        // 2. Nordic Air Purifier X2 distributor delay in Northeast & South (-68% volume)
        if (mSpec.month === "2025-10" && sku.product === "Nordic Air Purifier X2") {
          if (region === "Northeast" || region === "South") {
            units = Math.max(4, Math.round(units * 0.30));
          }
        }

        // 3. SmartHome Hub v3 heavy promotional discounting in West & Northeast (-26% ASP + lower volume)
        if (mSpec.month === "2025-10" && sku.product === "SmartHome Hub v3") {
          unitPrice = Number((sku.basePrice * 0.74).toFixed(2));
          if (region === "West" || region === "Northeast") {
            units = Math.max(6, Math.round(units * 0.62));
          }
        }

        // 4. Velo Cordless Vacuum softer demand in Midwest
        if (mSpec.month === "2025-10" && sku.product === "Velo Cordless Vacuum" && region === "Midwest") {
          units = Math.max(4, Math.round(units * 0.45));
        }

        // Split monthly SKU+region volume into 2 realistic order batches
        const batch1Units = Math.max(1, Math.floor(units * 0.55));
        const batch2Units = Math.max(1, units - batch1Units);

        const batches = [
          { day: String(4 + ((sIdx * 3 + rIdx) % 10)).padStart(2, "0"), u: batch1Units },
          { day: String(16 + ((sIdx * 5 + rIdx) % 12)).padStart(2, "0"), u: batch2Units },
        ];

        batches.forEach((b) => {
          orderCounter++;
          const rev = Number((b.u * unitPrice).toFixed(2));
          rows.push({
            order_id: `ORD-${orderCounter}`,
            order_date: `${mSpec.month}-${b.day}`,
            product: sku.product,
            category: sku.category,
            region,
            units: b.u,
            unit_price: unitPrice,
            revenue: rev,
          });
        });
      });
    });
  });

  // Inject realistic data hygiene issues (duplicates, missing fields, invalid dates) for SalesDoctor to clean & report
  const duplicateRows = rows.slice(14, 24).map((r) => ({ ...r }));
  rows.push(...duplicateRows);

  // Missing category/region cells (will be imputed)
  rows[8].category = "";
  rows[27].category = "N/A";
  rows[42].region = "";
  rows[61].region = null;
  rows[85].revenue = ""; // Will be recovered via units * unit_price

  // Corrupted / unparseable dates & negative return test rows (will be dropped cleanly)
  rows.push(
    {
      order_id: "ORD-ERR-1",
      order_date: "TBD",
      product: "AeroBrew Espresso Pro",
      category: "Kitchen Appliances",
      region: "Northeast",
      units: 3,
      unit_price: 420,
      revenue: 1260,
    },
    {
      order_id: "ORD-ERR-2",
      order_date: "",
      product: "SmartHome Hub v3",
      category: "Connected Living",
      region: "West",
      units: 2,
      unit_price: 165,
      revenue: 330,
    },
    {
      order_id: "ORD-ERR-3",
      order_date: "2025-10-19",
      product: "Lumina Desk Lamp",
      category: "Lighting",
      region: "South",
      units: -2,
      unit_price: 95,
      revenue: -190,
    }
  );

  return {
    name: "OmniRetail_FY2025_Sales.csv",
    headers: [
      "order_id",
      "order_date",
      "product",
      "category",
      "region",
      "units",
      "unit_price",
      "revenue",
    ],
    rows,
  };
}

export function getApparelSampleDataset(): RawDataset {
  const skus: SkuSpec[] = [
    { product: "Merino Wool Overcoat", category: "Outerwear", basePrice: 290, baseMonthlyUnits: 140 },
    { product: "TrailRun GTX Sneaker", category: "Footwear", basePrice: 155, baseMonthlyUnits: 260 },
    { product: "Selvedge Denim Taper", category: "Denim", basePrice: 135, baseMonthlyUnits: 220 },
    { product: "Alpine Fleece Pullover", category: "Outerwear", basePrice: 110, baseMonthlyUnits: 250 },
    { product: "Canvas Weekender Bag", category: "Accessories", basePrice: 145, baseMonthlyUnits: 130 },
    { product: "Oxford Poplin Shirt", category: "Shirting", basePrice: 88, baseMonthlyUnits: 280 },
  ];

  const regions = ["Pacific", "East Coast", "Central", "Mountain"];
  const months = [
    { month: "2025-06", factor: 0.94 },
    { month: "2025-07", factor: 0.98 },
    { month: "2025-08", factor: 1.04 },
    { month: "2025-09", factor: 1.07 },
    { month: "2025-10", factor: 1.11 },
    { month: "2025-11", factor: 1.05 }, // November drop
  ];

  const rows: Record<string, unknown>[] = [];
  let id = 8800;

  months.forEach((mSpec, mIdx) => {
    skus.forEach((sku, sIdx) => {
      regions.forEach((region, rIdx) => {
        const seed = (mIdx + 3) * 89 + (sIdx + 2) * 31 + rIdx * 13;
        const jitter = 0.9 + deterministicNoise(seed) * 0.2;
        const rw = region === "Pacific" ? 0.34 : region === "East Coast" ? 0.29 : 0.185;
        let units = Math.max(3, Math.round(sku.baseMonthlyUnits * rw * mSpec.factor * jitter));
        let price = sku.basePrice;

        if (mSpec.month === "2025-11" && sku.product === "Merino Wool Overcoat") {
          if (region === "Pacific" || region === "East Coast") {
            units = Math.max(2, Math.round(units * 0.32));
          }
        }
        if (mSpec.month === "2025-11" && sku.product === "TrailRun GTX Sneaker") {
          price = Number((sku.basePrice * 0.78).toFixed(2));
          units = Math.max(3, Math.round(units * 0.65));
        }

        id++;
        rows.push({
          order_id: `HB-${id}`,
          order_date: `${mSpec.month}-${String(5 + ((sIdx * 4 + rIdx) % 20)).padStart(2, "0")}`,
          product: sku.product,
          category: sku.category,
          region,
          units,
          unit_price: price,
          revenue: Number((units * price).toFixed(2)),
        });
      });
    });
  });

  // Add a few duplicates and missing values
  rows.push(...rows.slice(3, 8).map((r) => ({ ...r })));
  rows[5].region = "";
  rows[12].category = "";

  return {
    name: "Harborline_Apparel_2025.xlsx",
    headers: ["order_id", "order_date", "product", "category", "region", "units", "unit_price", "revenue"],
    rows,
  };
}
