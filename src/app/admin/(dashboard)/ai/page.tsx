"use client";

import React, { useEffect, useState } from "react";
import { Bot, Check, PlusCircle, Send, ShieldAlert, Terminal, X } from "lucide-react";

const QUICK_COMMANDS = [
  "Show me all products with less than 10 pieces.",
  "Add 20 black T-shirts in size M.",
  "Show all pending orders.",
  "How much revenue did we generate this month?",
  "Which products are selling the most?",
  "Create a coupon SUMMER25 for 25% off.",
  "Change the announcement bar to Free Delivery on Orders Above Rs. 3000.",
  "Show products that are out of stock.",
];

export default function AdminAiPage() {
  const [conversations, setConversations] = useState<any[]>([]);
  const [actionLogs, setActionLogs] = useState<any[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadHistory() {
    const res = await fetch("/api/admin/ai", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setConversations(data.conversations ?? []);
      setActionLogs(data.actionLogs ?? []);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function openConversation(id: number) {
    setActiveConvId(id);
    const res = await fetch(`/api/admin/ai?conversationId=${id}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setMessages(d.conversation?.messages ?? []);
    }
  }

  async function sendCommand(cmdText: string) {
    if (!cmdText.trim() || loading) return;
    const text = cmdText.trim();
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, conversationId: activeConvId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `Error: ${data.error || "Failed to process command"}` },
        ]);
      } else {
        setActiveConvId(data.conversationId);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.reply,
            tool_results_json: data.toolExecutions,
          },
        ]);
      }
      await loadHistory();
    } finally {
      setLoading(false);
    }
  }

  async function resolvePendingAction(actionLogId: number, decision: "confirm" | "reject") {
    const res = await fetch("/api/admin/ai/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actionLogId, decision }),
    });
    const data = await res.json();
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content:
          decision === "confirm"
            ? `Confirmed & executed action #${actionLogId}: ${JSON.stringify(data.result)}`
            : `Rejected action #${actionLogId}. No database changes were made.`,
      },
    ]);
    await loadHistory();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold">
            Google Gemini Admin AI Command Center
          </h1>
          <p className="text-xs text-neutral-500">
            Authorized backend tool calling with RBAC enforcement, confirmation gating, and MySQL audit logs
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveConvId(null);
            setMessages([]);
          }}
          className="inline-flex items-center gap-2 rounded border border-neutral-300 bg-white px-4 py-2 text-xs font-medium hover:border-neutral-900"
        >
          <PlusCircle className="h-4 w-4" /> New Session
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Conversation History Sidebar */}
        <div className="rounded border border-neutral-200 bg-white p-4 lg:col-span-3">
          <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            Command History
          </h2>
          <div className="mt-3 space-y-1.5">
            {conversations.length === 0 ? (
              <p className="text-xs text-neutral-400">No previous AI sessions.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openConversation(c.id)}
                  className={`block w-full truncate rounded px-3 py-2 text-left text-xs ${
                    activeConvId === c.id
                      ? "bg-neutral-900 text-white"
                      : "hover:bg-stone-100"
                  }`}
                >
                  {c.title}
                </button>
              ))
            )}
          </div>

          <h2 className="mt-6 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            Recent Tool Executions
          </h2>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
            {actionLogs.slice(0, 10).map((l) => (
              <div key={l.id} className="rounded border border-neutral-200 p-2 text-[11px]">
                <div className="flex items-center justify-between font-medium">
                  <span>{l.tool_name}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${
                      l.status === "executed"
                        ? "bg-emerald-100 text-emerald-800"
                        : l.status === "pending_confirmation"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {l.status}
                  </span>
                </div>
                {l.status === "pending_confirmation" && (
                  <div className="mt-2 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => resolvePendingAction(l.id, "confirm")}
                      className="flex-1 rounded bg-neutral-900 py-1 text-white"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => resolvePendingAction(l.id, "reject")}
                      className="flex-1 rounded border border-neutral-300 py-1"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Main Chat Interface */}
        <div className="flex h-[640px] flex-col rounded border border-neutral-200 bg-white lg:col-span-9">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.length === 0 && (
              <div className="py-8">
                <div className="flex items-center gap-2 text-sm font-medium text-neutral-700">
                  <Bot className="h-5 w-5" /> Ready to execute business operations
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  Try one of these natural language commands:
                </p>
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {QUICK_COMMANDS.map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => sendCommand(cmd)}
                      className="rounded border border-neutral-200 bg-stone-50 p-3 text-left text-xs hover:border-neutral-900"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded px-4 py-3 text-sm whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-neutral-900 text-white"
                      : "border border-neutral-200 bg-stone-50 text-neutral-900"
                  }`}
                >
                  {m.content}
                </div>

                {Array.isArray(m.tool_results_json) && m.tool_results_json.length > 0 && (
                  <div className="mt-2 w-full max-w-[85%] space-y-2">
                    {m.tool_results_json.map((tr: any, tIdx: number) => (
                      <div
                        key={tIdx}
                        className="rounded border border-neutral-200 bg-white p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            <Terminal className="h-3.5 w-3.5 text-neutral-500" />
                            Tool: {tr.toolName}
                          </span>
                          <span className="uppercase text-neutral-500">{tr.status}</span>
                        </div>
                        {tr.status === "pending_confirmation" && tr.actionLogId && (
                          <div className="mt-2 rounded border border-amber-300 bg-amber-50 p-3">
                            <p className="flex items-center gap-1.5 font-medium text-amber-900">
                              <ShieldAlert className="h-4 w-4" /> Confirmation Required
                            </p>
                            <p className="mt-1 text-amber-800">{tr.previewSummary}</p>
                            <div className="mt-2.5 flex gap-2">
                              <button
                                type="button"
                                onClick={() => resolvePendingAction(tr.actionLogId, "confirm")}
                                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-white"
                              >
                                <Check className="h-3.5 w-3.5" /> Confirm & Execute
                              </button>
                              <button
                                type="button"
                                onClick={() => resolvePendingAction(tr.actionLogId, "reject")}
                                className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-3 py-1.5"
                              >
                                <X className="h-3.5 w-3.5" /> Reject
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="text-xs text-neutral-500 italic">
                Gemini is analyzing intent and executing validated backend tools...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendCommand(input);
            }}
            className="flex gap-2 border-t border-neutral-200 p-4"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Command Gemini (e.g., 'Add 20 black T-shirts in size M' or 'Create 20% discount on hoodies')..."
              className="flex-1 rounded border border-neutral-300 px-4 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-2 rounded bg-neutral-950 px-5 py-2.5 text-xs font-medium tracking-wider text-white uppercase disabled:opacity-40"
            >
              <Send className="h-4 w-4" /> Execute
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
