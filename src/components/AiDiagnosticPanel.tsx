import { useState } from "react";
import { Send, RotateCcw, Copy, Check, AlertCircle } from "lucide-react";
import type { DataHygieneReport, DropDiagnostics } from "../lib/salesEngine";
import { buildAIContextPayload } from "../lib/salesEngine";

interface AiDiagnosticPanelProps {
  diagnostics: DropDiagnostics;
  hygiene: DataHygieneReport;
}

interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
}

function fmtMoney(n: number): string {
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return n < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function AiDiagnosticPanel({ diagnostics, hygiene }: AiDiagnosticPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const targetMonthName = diagnostics.targetLabel.split(" ")[0] || diagnostics.targetLabel;
  const quickPrompts = [
    `Why did sales fall in ${targetMonthName}?`,
    "Was this drop caused by unit volume or lower prices?",
    "Which SKU and region combination should we fix first?",
    "Give me a 3-point commercial recovery plan for leadership.",
  ];

  const askQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const context = buildAIContextPayload(diagnostics, hygiene);
      const response = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          context,
        }),
      });

      const data = (await response.json()) as { answer?: string; error?: string };
      if (!response.ok || !data.answer) {
        throw new Error(data.error || "Unable to reach the diagnostic analyst.");
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: "model",
          text: data.answer!,
        },
      ]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate analysis.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard blocked in some embedded contexts
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Grounded Numerical Scope (Source of Truth) */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">
            Grounded Numbers Scope
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            All numbers below are calculated deterministically before the AI explains them.
          </p>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-500">Comparison Window</span>
            <span className="font-mono font-medium text-slate-900">
              {diagnostics.baselineLabel} → {diagnostics.targetLabel}
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-500">Net Revenue Change</span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                diagnostics.totalDeltaDollar < 0 ? "text-red-600" : "text-emerald-600"
              }`}
            >
              {fmtMoney(diagnostics.totalDeltaDollar)} ({diagnostics.totalDeltaPct}%)
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-500">Volume Effect</span>
            <span className="font-mono tabular-nums text-slate-900">
              {fmtMoney(diagnostics.volumeEffectDollar)}
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-500">Price / Mix Effect</span>
            <span className="font-mono tabular-nums text-slate-900">
              {fmtMoney(diagnostics.priceMixEffectDollar)}
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-500">Top Drop SKU</span>
            <span className="font-medium text-slate-900 text-right max-w-[170px] truncate">
              {diagnostics.productBreakdown[0]?.name ?? "—"}
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-500">Primary Impact Region</span>
            <span className="font-medium text-slate-900">
              {diagnostics.regionBreakdown[0]?.name ?? "—"}
            </span>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <div className="text-[11px] font-semibold text-slate-500 mb-2">
            Suggested Questions
          </div>
          <div className="space-y-1.5">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => askQuestion(prompt)}
                className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Conversational Analyst */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[540px] max-h-[680px]">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">
              SalesDoctor AI Analyst
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Explains computed root causes and suggests corrective actions
            </p>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Thread
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-12">
              <h4 className="text-sm font-semibold text-slate-900">
                Ask about your {diagnostics.targetLabel} performance
              </h4>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Every response is strictly grounded in your cleaned dataset ({hygiene.cleanedRowCount.toLocaleString()} rows) and exact attribution figures—zero guessed metrics.
              </p>
              <button
                type="button"
                onClick={() => askQuestion(`Why did sales fall in ${targetMonthName}?`)}
                className="mt-5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Explain {targetMonthName} Drop
              </button>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-[13px] leading-relaxed ${
                    msg.role === "user"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-50 border border-slate-200 text-slate-800"
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.text.replace(/\*\*/g, "").replace(/^\s*\* /gm, "• ")}</div>
                  {msg.role === "model" && (
                    <div className="mt-2 pt-2 border-t border-slate-200/70 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-500">
                Analyzing computed attribution drivers...
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(input);
          }}
          className="p-4 border-t border-slate-200 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask e.g. "Why did sales fall in ${targetMonthName}?"`}
            disabled={loading}
            className="flex-1 px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Ask Analyst
          </button>
        </form>
      </div>
    </div>
  );
}
