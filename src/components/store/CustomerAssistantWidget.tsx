"use client";

import React, { useState } from "react";
import Link from "next/link";
import { MessageSquare, Send, Sparkles, X } from "lucide-react";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  products?: Array<{ name: string; slug: string; url: string; pricePKR: number }>;
}

const SUGGESTIONS = [
  "Which fabric is best for Pakistani summer?",
  "What is the difference between slim fit and regular fit?",
  "Show me black products in size M",
  "Suggest a monochrome casual outfit",
];

export function CustomerAssistantWidget({
  assistantName = "meh. Stylist",
  enabled = true,
}: {
  assistantName?: string;
  enabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: `Hello — I am ${assistantName}. Ask me about fabrics, sizing, outfit pairing, or live product availability.`,
    },
  ]);

  if (!enabled) return null;

  async function sendMessage(text: string) {
    if (!text.trim() || loading) return;
    const nextUser: ChatMessage = { role: "user", text: text.trim() };
    const updatedHistory = [...messages, nextUser];
    setMessages(updatedHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text.trim(),
          history: updatedHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: data.error || "Assistant is temporarily unavailable. Please try again later.",
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: data.reply,
            products: data.recommendedProducts ?? [],
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Connection interrupted. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="no-print fixed right-5 bottom-5 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2.5 bg-neutral-950 px-5 py-3.5 text-xs font-medium tracking-[0.16em] text-stone-50 uppercase shadow-2xl transition hover:bg-neutral-800"
        >
          <Sparkles className="h-4 w-4" />
          <span>{assistantName}</span>
        </button>
      ) : (
        <div className="flex h-[520px] w-[360px] max-w-[calc(100vw-2.5rem)] flex-col border border-neutral-300 bg-white text-neutral-900 shadow-2xl">
          <div className="flex items-center justify-between bg-neutral-950 px-4 py-3.5 text-white">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-stone-300" />
              <span className="text-xs font-medium tracking-[0.16em] uppercase">
                {assistantName}
              </span>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close assistant">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-stone-50 p-4 text-sm">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-neutral-900 text-white"
                      : "border border-neutral-200 bg-white text-neutral-800"
                  }`}
                >
                  {m.text}
                </div>
                {m.products && m.products.length > 0 && (
                  <div className="mt-2 flex w-full flex-col gap-1.5">
                    {m.products.map((p) => (
                      <Link
                        key={p.slug}
                        href={p.url}
                        className="flex items-center justify-between border border-neutral-200 bg-white px-3 py-2 text-xs hover:border-neutral-900"
                      >
                        <span className="font-medium">{p.name}</span>
                        <span className="text-neutral-600">
                          Rs. {Math.round(p.pricePKR).toLocaleString()}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="text-xs text-neutral-500 italic">Checking live catalog...</div>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto border-t border-neutral-200 bg-white px-3 py-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => sendMessage(s)}
                className="shrink-0 border border-neutral-200 bg-stone-50 px-2.5 py-1 text-[11px] text-neutral-700 hover:border-neutral-900"
              >
                {s}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex border-t border-neutral-200 bg-white p-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about fit, fabric, or stock..."
              className="flex-1 px-2 py-1.5 text-xs focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="bg-neutral-900 px-3 py-1.5 text-white disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
