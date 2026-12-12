"use client";

import React, { useEffect, useState } from "react";

export default function AdminSettingsPage() {
  const [data, setData] = useState<any>(null);
  const [commerce, setCommerce] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [savedMsg, setSavedMsg] = useState("");

  async function load() {
    const res = await fetch("/api/admin/settings", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setData(d);
      setCommerce(d.config?.commerce);
      setTemplates(d.templates ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveCommerce(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patch: { commerce } }),
    });
    if (res.ok) {
      setSavedMsg("System settings saved and published.");
      load();
    }
  }

  async function saveTemplate(tpl: any) {
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateUpdate: {
          id: tpl.id,
          subject: tpl.subject || "",
          bodyTemplate: tpl.body_template,
          isActive: Boolean(tpl.is_active),
        },
      }),
    });
    if (res.ok) {
      setSavedMsg(`Updated template "${tpl.name}".`);
      load();
    }
  }

  if (!data || !commerce) {
    return <div className="py-12 text-sm text-neutral-500">Loading settings...</div>;
  }

  const st = data.integrationsStatus || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-semibold">System Settings & Integrations</h1>
        <p className="text-xs text-neutral-500">
          Commerce configuration, payment & AI status, notification templates, and newsletter subscribers
        </p>
      </div>

      {savedMsg && (
        <div className="rounded border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Gemini AI", st.geminiConfigured ? "Configured" : "Missing API Key"],
          ["Safepay", st.safepayConfigured ? `Ready (${st.safepayEnv})` : "Keys Not Set"],
          ["Storage", st.storageProvider],
          ["Email", st.emailProvider],
          ["Courier", st.courierProvider],
        ].map(([k, v]) => (
          <div key={k} className="rounded border bg-white p-3 text-xs">
            <p className="text-neutral-500 uppercase">{k}</p>
            <p className="mt-1 font-semibold">{v}</p>
          </div>
        ))}
      </div>

      <form onSubmit={saveCommerce} className="grid grid-cols-1 gap-4 rounded border bg-white p-6 text-xs sm:grid-cols-3">
        <div>
          <label className="block font-medium">Currency</label>
          <input
            value={commerce.currency}
            onChange={(e) => setCommerce({ ...commerce, currency: e.target.value })}
            className="mt-1 w-full border px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium">Default Shipping (PKR)</label>
          <input
            type="number"
            value={commerce.defaultShippingCharge}
            onChange={(e) =>
              setCommerce({ ...commerce, defaultShippingCharge: Number(e.target.value) })
            }
            className="mt-1 w-full border px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium">Free Shipping Threshold (PKR)</label>
          <input
            type="number"
            value={commerce.freeShippingThreshold}
            onChange={(e) =>
              setCommerce({ ...commerce, freeShippingThreshold: Number(e.target.value) })
            }
            className="mt-1 w-full border px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium">Tax Rate (%)</label>
          <input
            type="number"
            value={commerce.taxRatePercent}
            onChange={(e) => setCommerce({ ...commerce, taxRatePercent: Number(e.target.value) })}
            className="mt-1 w-full border px-3 py-2"
          />
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={commerce.taxEnabled}
              onChange={(e) => setCommerce({ ...commerce, taxEnabled: e.target.checked })}
            />
            Enable Tax
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={commerce.codEnabled}
              onChange={(e) => setCommerce({ ...commerce, codEnabled: e.target.checked })}
            />
            Cash on Delivery
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={commerce.onlinePaymentEnabled}
              onChange={(e) =>
                setCommerce({ ...commerce, onlinePaymentEnabled: e.target.checked })
              }
            />
            Online Payments (Safepay)
          </label>
          <label className="flex items-center gap-2 text-red-700">
            <input
              type="checkbox"
              checked={commerce.maintenanceMode}
              onChange={(e) => setCommerce({ ...commerce, maintenanceMode: e.target.checked })}
            />
            Maintenance Mode
          </label>
        </div>
        <button
          type="submit"
          className="bg-neutral-950 px-5 py-2.5 text-white uppercase sm:w-fit"
        >
          Save System Settings
        </button>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded border bg-white p-5 text-xs">
          <h2 className="text-sm font-semibold">Email & Notification Templates</h2>
          <div className="mt-3 space-y-4">
            {templates.map((t: any, idx: number) => (
              <div key={t.id} className="space-y-2 border p-3">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{t.name}</p>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={Boolean(t.is_active)}
                      onChange={(e) => {
                        const next = [...templates];
                        next[idx] = { ...next[idx], is_active: e.target.checked ? 1 : 0 };
                        setTemplates(next);
                      }}
                    />
                    Active
                  </label>
                </div>
                <input
                  value={t.subject || ""}
                  onChange={(e) => {
                    const next = [...templates];
                    next[idx] = { ...next[idx], subject: e.target.value };
                    setTemplates(next);
                  }}
                  placeholder="Email subject"
                  className="w-full border px-2 py-1.5"
                />
                <textarea
                  rows={2}
                  value={t.body_template}
                  onChange={(e) => {
                    const next = [...templates];
                    next[idx] = { ...next[idx], body_template: e.target.value };
                    setTemplates(next);
                  }}
                  className="w-full border px-2 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => saveTemplate(t)}
                  className="bg-neutral-900 px-3 py-1.5 text-white uppercase"
                >
                  Save Template
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded border bg-white p-5 text-xs">
          <h2 className="text-sm font-semibold">
            Newsletter Subscribers ({(data.subscribers ?? []).length})
          </h2>
          <div className="mt-3 max-h-80 divide-y overflow-y-auto">
            {(data.subscribers ?? []).map((s: any) => (
              <div key={s.id} className="flex justify-between py-2">
                <span>{s.email}</span>
                <span className="uppercase text-neutral-500">{s.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
