import express from "express";
import type { Request, Response } from "express";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please verify your API key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

interface ChatTurn {
  role: "user" | "model";
  text: string;
}

interface DiagnoseRequestBody {
  question?: string;
  history?: ChatTurn[];
  context?: Record<string, unknown>;
}

const SYSTEM_INSTRUCTION = `You are SalesDoctor's senior retail revenue analyst.
Your sole role is to EXPLAIN pre-computed sales diagnostics provided in the JSON context.
CRITICAL RULES:
0. All money values are in Indian rupees. Write them with ₹, even where a field name says "Dollar".
1. Every number you cite (revenues, dollar drops, percentage declines, unit counts, contribution shares, duplicate/missing row counts) MUST come verbatim or by direct ratio from the provided JSON context. Never invent or guess figures.
2. Lead directly with the root cause in plain executive English, citing exact rupee amounts, percentages, product SKUs/categories, and regions.
3. Explain whether the drop was driven primarily by unit volume contraction, average selling price / discounting erosion, or both (using the priceVolumeMix breakdown).
4. Keep responses concise, structured, and actionable (short paragraphs or crisp numbered points, under 220 words unless asked for a deep dive).
5. End with 2-3 specific, measurable commercial actions tied to the affected SKUs and regions.`;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));
    let aiCalls: number[] = [];
  app.use("/api", (_req: Request, res: Response, next: () => void) => {
    const now = Date.now();
    aiCalls = aiCalls.filter((t) => now - t < 10 * 60 * 1000);
    if (aiCalls.length >= 20) {
      res.status(429).json({ error: "Too many AI requests. Please try again in a few minutes." });
      return;
    }
    aiCalls.push(now);
    next();
  });

  app.post("/api/diagnose", async (req: Request, res: Response) => {
    try {
      const body = req.body as DiagnoseRequestBody;
      const question = typeof body?.question === "string" ? body.question.trim() : "";
      const context = body?.context;

      if (!question) {
        res.status(400).json({ error: "Please enter a diagnostic question." });
        return;
      }
      if (!context || typeof context !== "object") {
        res.status(400).json({ error: "Missing computed sales diagnostic context." });
        return;
      }

      const ai = getGeminiClient();
      const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

      const contextMessage = `COMPUTED SALES DIAGNOSTICS (SOURCE OF TRUTH):\n${JSON.stringify(context, null, 2)}`;

      const contents = [
        {
          role: "user" as const,
          parts: [{ text: contextMessage }],
        },
        {
          role: "model" as const,
          parts: [
            {
              text: "Understood. I have reviewed the deterministic drop attribution, product and regional deltas, price/volume decomposition, and data hygiene metrics. Ask your diagnostic question.",
            },
          ],
        },
        ...history.map((turn) => ({
          role: turn.role === "model" ? ("model" as const) : ("user" as const),
          parts: [{ text: String(turn.text || "") }],
        })),
        {
          role: "user" as const,
          parts: [{ text: question }],
        },
      ];

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const answer = response.text?.trim();
      if (!answer) {
        res.status(502).json({ error: "The diagnostic model returned an empty response." });
        return;
      }

      res.json({ answer });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to generate diagnosis.";
      console.error("SalesDoctor /api/diagnose error:", message);
      const status = message.includes("GEMINI_API_KEY") ? 500 : 502;
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/report-summary", async (req: Request, res: Response) => {
    try {
      const body = req.body as { context?: Record<string, unknown> };
      if (!body?.context || typeof body.context !== "object") {
        res.status(400).json({ error: "Missing diagnostic context." });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Generate an executive one-page PDF briefing strictly from these computed metrics:\n${JSON.stringify(body.context)}`,
        config: {
          systemInstruction:
            "Return concise, board-ready retail diagnostic findings and concrete corrective actions grounded strictly in the provided numbers.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: "One-sentence executive diagnosis with exact rupee drop and primary driver.",
              },
              findings: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3 concise bullet findings citing exact products, regions, and metrics.",
              },
              actions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3 prioritized commercial actions with target SKU/region and expected recovery focus.",
              },
            },
            required: ["headline", "findings", "actions"],
          },
        },
      });

      const raw = (response.text ?? "{}").trim();
      const parsed = JSON.parse(raw) as {
        headline?: string;
        findings?: string[];
        actions?: string[];
      };

      res.json({
        headline: parsed.headline ?? "",
        findings: Array.isArray(parsed.findings) ? parsed.findings.slice(0, 4) : [],
        actions: Array.isArray(parsed.actions) ? parsed.actions.slice(0, 4) : [],
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to generate PDF executive summary.";
      console.error("SalesDoctor /api/report-summary error:", message);
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SalesDoctor server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
