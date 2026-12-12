"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Save,
  Trash2,
  Upload,
} from "lucide-react";

export default function AdminCustomizePage() {
  const [config, setConfig] = useState<any>(null);
  const [theme, setTheme] = useState<any>(null);
  const [sections, setSections] = useState<any[]>([]);
  const [banners, setBanners] = useState<any[]>([]);
  const [navItems, setNavItems] = useState<any[]>([]);
  const [statusMsg, setStatusMsg] = useState("");
  const [editingSection, setEditingSection] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<
    "brand" | "sections" | "banners" | "navigation" | "pages"
  >("brand");

  const [newSection, setNewSection] = useState({
    sectionKey: "",
    sectionType: "custom_content",
    heading: "",
    subheading: "",
    buttonLabel: "Explore",
    buttonHref: "/shop",
  });
  const [newBanner, setNewBanner] = useState({
    placement: "hero",
    title: "",
    subtitle: "",
    badgeText: "",
    imageUrl: "/images/banners/hero-main.svg",
    ctaLabel: "Shop Now",
    ctaHref: "/shop",
  });
  const [newNav, setNewNav] = useState({
    location: "header",
    label: "",
    href: "/shop",
    sortOrder: 10,
  });

  async function load() {
    const res = await fetch("/api/admin/customize", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setConfig(d.draftConfig);
      setTheme(d.draftTheme);
      setSections(d.sections ?? []);
      setBanners(d.banners ?? []);
      setNavItems(d.navigation ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function postCustomize(body: Record<string, unknown>, message: string) {
    const res = await fetch("/api/admin/customize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      setStatusMsg(message);
      await load();
    } else {
      const err = await res.json();
      setStatusMsg(`Error: ${err.error || "Failed"}`);
    }
  }

  async function uploadAsset(
    e: React.ChangeEvent<HTMLInputElement>,
    target: "logo" | "favicon" | "banner"
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "brand");
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const d = await res.json();
    if (res.ok && d.url) {
      if (target === "logo") {
        setConfig((p: any) => ({ ...p, brand: { ...p.brand, logoUrl: d.url } }));
      } else if (target === "favicon") {
        setConfig((p: any) => ({ ...p, brand: { ...p.brand, faviconUrl: d.url } }));
      } else {
        setNewBanner((p) => ({ ...p, imageUrl: d.url }));
      }
    }
  }

  async function moveSection(idx: number, dir: -1 | 1) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setSections(copy);
    await postCustomize(
      { action: "reorder_sections", orderedIds: copy.map((s) => s.id) },
      "Section order updated"
    );
  }

  if (!config || !theme) {
    return <div className="py-12 text-sm text-neutral-500">Loading Website Builder...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold">
            Dynamic Website Customization & Homepage Builder
          </h1>
          <p className="text-xs text-neutral-500">
            Save drafts, preview live storefront changes, and publish to MySQL without touching source code
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/?preview=draft"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded border border-neutral-300 bg-white px-4 py-2 text-xs font-medium"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Preview Draft
          </a>
          <button
            type="button"
            onClick={() =>
              postCustomize(
                { action: "save_config", patch: config, publishImmediately: false },
                "Saved as draft! Click Preview Draft to inspect."
              )
            }
            className="inline-flex items-center gap-1.5 rounded border border-neutral-900 bg-white px-4 py-2 text-xs font-medium"
          >
            <Save className="h-3.5 w-3.5" /> Save Draft
          </button>
          <button
            type="button"
            onClick={async () => {
              await postCustomize(
                { action: "save_config", patch: config, publishImmediately: true },
                "Publishing..."
              );
              await postCustomize({ action: "publish_all" }, "All changes published live!");
            }}
            className="inline-flex items-center gap-1.5 rounded bg-neutral-950 px-5 py-2 text-xs font-medium text-white"
          >
            <Globe className="h-3.5 w-3.5" /> Publish Live
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          {statusMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3 text-xs">
        {(
          [
            ["brand", "Brand, Theme & Colors"],
            ["sections", "Homepage Builder"],
            ["banners", "Hero & Promo Banners"],
            ["navigation", "Header & Footer Nav"],
            ["pages", "Footer, Contact & Policies"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`rounded px-4 py-2 font-medium uppercase ${
              activeTab === id ? "bg-neutral-950 text-white" : "border bg-white text-neutral-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "brand" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="space-y-4 rounded border bg-white p-6">
            <h2 className="text-sm font-semibold uppercase">Brand Identity & SEO</h2>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium">Brand Name (Dynamic Everywhere)</label>
                <input
                  value={config.brand.name}
                  onChange={(e) =>
                    setConfig({ ...config, brand: { ...config.brand, name: e.target.value } })
                  }
                  className="mt-1 w-full border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-medium">Website Title</label>
                <input
                  value={config.brand.siteTitle}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      brand: { ...config.brand, siteTitle: e.target.value },
                    })
                  }
                  className="mt-1 w-full border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-medium">Site Description</label>
                <textarea
                  rows={2}
                  value={config.brand.siteDescription}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      brand: { ...config.brand, siteDescription: e.target.value },
                    })
                  }
                  className="mt-1 w-full border px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium">Logo URL</label>
                  <div className="mt-1 flex gap-1">
                    <input
                      value={config.brand.logoUrl}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          brand: { ...config.brand, logoUrl: e.target.value },
                        })
                      }
                      className="w-full border px-2 py-1.5"
                    />
                    <label className="cursor-pointer border bg-stone-50 px-2 py-1.5">
                      <Upload className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => uploadAsset(e, "logo")}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block font-medium">Favicon URL</label>
                  <div className="mt-1 flex gap-1">
                    <input
                      value={config.brand.faviconUrl}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          brand: { ...config.brand, faviconUrl: e.target.value },
                        })
                      }
                      className="w-full border px-2 py-1.5"
                    />
                    <label className="cursor-pointer border bg-stone-50 px-2 py-1.5">
                      <Upload className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => uploadAsset(e, "favicon")}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>
              <div className="border-t pt-3">
                <label className="block font-medium">Announcement Bar Text</label>
                <input
                  value={config.announcementBar.text}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      announcementBar: { ...config.announcementBar, text: e.target.value },
                    })
                  }
                  className="mt-1 w-full border px-3 py-2"
                />
                <label className="mt-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.announcementBar.enabled}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        announcementBar: {
                          ...config.announcementBar,
                          enabled: e.target.checked,
                        },
                      })
                    }
                  />
                  Enable Announcement Bar
                </label>
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded border bg-white p-6">
            <h2 className="text-sm font-semibold uppercase">Theme, Colors & Typography</h2>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {(["light", "dark", "editorial"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    postCustomize(
                      { action: "save_theme", themeMode: m, publishImmediately: false },
                      `Switched draft theme to ${m}`
                    )
                  }
                  className={`border py-2 uppercase ${
                    theme.theme_mode === m ? "border-neutral-900 bg-neutral-900 text-white" : ""
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              {[
                ["primary_color", "Primary"],
                ["secondary_color", "Secondary"],
                ["background_color", "Background"],
                ["surface_color", "Surface"],
                ["text_color", "Text"],
                ["accent_color", "Accent"],
              ].map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px]">{label}</label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={theme[field] || "#111111"}
                      onChange={(e) => setTheme({ ...theme, [field]: e.target.value })}
                      className="h-8 w-10 cursor-pointer border"
                    />
                    <span className="font-mono text-[11px]">{theme[field]}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block">Heading Font</label>
                <input
                  value={theme.heading_font}
                  onChange={(e) => setTheme({ ...theme, heading_font: e.target.value })}
                  className="mt-1 w-full border px-2 py-1.5"
                />
              </div>
              <div>
                <label className="block">Body Font</label>
                <input
                  value={theme.body_font}
                  onChange={(e) => setTheme({ ...theme, body_font: e.target.value })}
                  className="mt-1 w-full border px-2 py-1.5"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                postCustomize(
                  {
                    action: "save_theme",
                    primaryColor: theme.primary_color,
                    secondaryColor: theme.secondary_color,
                    backgroundColor: theme.background_color,
                    surfaceColor: theme.surface_color,
                    textColor: theme.text_color,
                    accentColor: theme.accent_color,
                    headingFont: theme.heading_font,
                    bodyFont: theme.body_font,
                    publishImmediately: true,
                  },
                  "Theme colors & typography published!"
                )
              }
              className="bg-neutral-900 px-4 py-2 text-xs text-white uppercase"
            >
              Apply & Publish Theme
            </button>
          </section>
        </div>
      )}

      {activeTab === "sections" && (
        <section className="rounded border bg-white p-6">
          <h2 className="text-sm font-semibold uppercase">Homepage Section Builder</h2>
          <p className="mt-1 text-xs text-neutral-500">
            Reorder, edit headings/CTAs, show/hide, delete, or add sections dynamically.
          </p>

          <div className="mt-4 space-y-2">
            {sections.map((s, idx) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 border p-3 text-xs"
              >
                <div>
                  <p className="font-semibold">
                    {s.sort_order}. {s.heading}{" "}
                    <span className="ml-1 font-mono text-[11px] text-neutral-400">
                      ({s.section_type})
                    </span>
                  </p>
                  {s.subheading && <p className="text-neutral-500">{s.subheading}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => moveSection(idx, -1)}
                    className="border p-1"
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSection(idx, 1)}
                    className="border p-1"
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSection(s)}
                    className="inline-flex items-center gap-1 border px-2.5 py-1"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      postCustomize(
                        {
                          action: "upsert_section",
                          id: s.id,
                          sectionKey: s.section_key,
                          sectionType: s.section_type,
                          heading: s.heading,
                          subheading: s.subheading,
                          buttonLabel: s.button_label,
                          buttonHref: s.button_href,
                          isVisible: !s.draft_is_visible,
                          publishImmediately: true,
                        },
                        `Toggled ${s.heading}`
                      )
                    }
                    className="inline-flex items-center gap-1 border px-2.5 py-1"
                  >
                    {s.draft_is_visible ? (
                      <>
                        <Eye className="h-3.5 w-3.5" /> Visible
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> Hidden
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      postCustomize({ action: "delete_section", id: s.id }, "Section deleted")
                    }
                    className="border border-red-200 p-1 text-red-600"
                    aria-label="Delete section"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {editingSection && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postCustomize(
                  {
                    action: "upsert_section",
                    id: editingSection.id,
                    sectionKey: editingSection.section_key,
                    sectionType: editingSection.section_type,
                    heading: editingSection.heading,
                    subheading: editingSection.subheading,
                    buttonLabel: editingSection.button_label,
                    buttonHref: editingSection.button_href,
                    isVisible: Boolean(editingSection.draft_is_visible),
                    publishImmediately: true,
                  },
                  `Updated section "${editingSection.heading}"`
                );
                setEditingSection(null);
              }}
              className="mt-4 grid grid-cols-1 gap-2 border border-neutral-900 bg-stone-50 p-4 text-xs sm:grid-cols-4"
            >
              <input
                required
                placeholder="Heading"
                value={editingSection.heading}
                onChange={(e) =>
                  setEditingSection({ ...editingSection, heading: e.target.value })
                }
                className="border bg-white px-2 py-1.5"
              />
              <input
                placeholder="Subheading"
                value={editingSection.subheading || ""}
                onChange={(e) =>
                  setEditingSection({ ...editingSection, subheading: e.target.value })
                }
                className="border bg-white px-2 py-1.5"
              />
              <input
                placeholder="Button Label"
                value={editingSection.button_label || ""}
                onChange={(e) =>
                  setEditingSection({ ...editingSection, button_label: e.target.value })
                }
                className="border bg-white px-2 py-1.5"
              />
              <div className="flex gap-2">
                <input
                  placeholder="Button Link"
                  value={editingSection.button_href || ""}
                  onChange={(e) =>
                    setEditingSection({ ...editingSection, button_href: e.target.value })
                  }
                  className="flex-1 border bg-white px-2 py-1.5"
                />
                <button type="submit" className="bg-neutral-900 px-3 text-white uppercase">
                  Save
                </button>
              </div>
            </form>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              postCustomize(
                {
                  action: "upsert_section",
                  ...newSection,
                  sectionKey: newSection.sectionKey || `custom_${Date.now()}`,
                  sortOrder: sections.length + 1,
                  isVisible: true,
                  publishImmediately: true,
                },
                "Added new homepage section"
              );
              setNewSection({
                sectionKey: "",
                sectionType: "custom_content",
                heading: "",
                subheading: "",
                buttonLabel: "Explore",
                buttonHref: "/shop",
              });
            }}
            className="mt-5 grid grid-cols-1 gap-2 border-t pt-4 text-xs sm:grid-cols-5"
          >
            <select
              value={newSection.sectionType}
              onChange={(e) => setNewSection({ ...newSection, sectionType: e.target.value })}
              className="border px-2 py-2"
            >
              <option value="custom_content">Custom Content</option>
              <option value="flash_sale">Flash Sale Grid</option>
              <option value="featured_products">Featured Products</option>
              <option value="promo_banner">Promotional Banner</option>
            </select>
            <input
              required
              placeholder="Section Heading"
              value={newSection.heading}
              onChange={(e) => setNewSection({ ...newSection, heading: e.target.value })}
              className="border px-2 py-2"
            />
            <input
              placeholder="Subheading"
              value={newSection.subheading}
              onChange={(e) => setNewSection({ ...newSection, subheading: e.target.value })}
              className="border px-2 py-2"
            />
            <input
              placeholder="Button Target (/shop)"
              value={newSection.buttonHref}
              onChange={(e) => setNewSection({ ...newSection, buttonHref: e.target.value })}
              className="border px-2 py-2"
            />
            <button type="submit" className="bg-neutral-900 px-3 py-2 text-white uppercase">
              Add Section
            </button>
          </form>
        </section>
      )}

      {activeTab === "banners" && (
        <section className="rounded border bg-white p-6 text-xs">
          <h2 className="text-sm font-semibold uppercase">Hero & Promotional Banners</h2>
          <div className="mt-3 space-y-2">
            {banners.map((b) => (
              <div key={b.id} className="flex items-center justify-between border p-2.5">
                <div>
                  <span className="font-semibold uppercase">[{b.placement}]</span> {b.title}
                </div>
                <button
                  onClick={() =>
                    postCustomize({ action: "delete_banner", id: b.id }, "Banner deleted")
                  }
                  className="text-red-600 underline"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postCustomize({ action: "upsert_banner", ...newBanner, isActive: true }, "Banner saved");
            }}
            className="mt-4 grid grid-cols-1 gap-2 border-t pt-4 sm:grid-cols-2"
          >
            <select
              value={newBanner.placement}
              onChange={(e) => setNewBanner({ ...newBanner, placement: e.target.value })}
              className="border px-2 py-1.5"
            >
              <option value="hero">Hero Banner</option>
              <option value="promo">Promo Banner</option>
            </select>
            <input
              placeholder="Badge Text (e.g. CAPSULE 02)"
              value={newBanner.badgeText}
              onChange={(e) => setNewBanner({ ...newBanner, badgeText: e.target.value })}
              className="border px-2 py-1.5"
            />
            <input
              required
              placeholder="Banner Title"
              value={newBanner.title}
              onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })}
              className="border px-2 py-1.5"
            />
            <input
              placeholder="Subtitle"
              value={newBanner.subtitle}
              onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })}
              className="border px-2 py-1.5"
            />
            <div className="flex gap-2 sm:col-span-2">
              <input
                value={newBanner.imageUrl}
                onChange={(e) => setNewBanner({ ...newBanner, imageUrl: e.target.value })}
                className="flex-1 border px-2 py-1.5"
              />
              <label className="cursor-pointer border bg-stone-50 px-3 py-1.5">
                Upload
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => uploadAsset(e, "banner")}
                  className="hidden"
                />
              </label>
            </div>
            <button type="submit" className="bg-neutral-900 px-4 py-2 text-white uppercase sm:w-fit">
              Save Banner
            </button>
          </form>
        </section>
      )}

      {activeTab === "navigation" && (
        <section className="rounded border bg-white p-6 text-xs">
          <h2 className="text-sm font-semibold uppercase">Header & Footer Navigation Editor</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postCustomize(
                { action: "upsert_nav", ...newNav, sortOrder: Number(newNav.sortOrder), isVisible: true },
                "Navigation link added"
              );
              setNewNav({ location: "header", label: "", href: "/shop", sortOrder: 10 });
            }}
            className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-5"
          >
            <select
              value={newNav.location}
              onChange={(e) => setNewNav({ ...newNav, location: e.target.value })}
              className="border px-2 py-2"
            >
              <option value="header">Header Navbar</option>
              <option value="footer_shop">Footer Shop</option>
              <option value="footer_company">Footer Company</option>
              <option value="footer_legal">Footer Legal</option>
            </select>
            <input
              required
              placeholder="Label (e.g. Sale)"
              value={newNav.label}
              onChange={(e) => setNewNav({ ...newNav, label: e.target.value })}
              className="border px-2 py-2"
            />
            <input
              required
              placeholder="Href (/shop)"
              value={newNav.href}
              onChange={(e) => setNewNav({ ...newNav, href: e.target.value })}
              className="border px-2 py-2"
            />
            <input
              type="number"
              placeholder="Order"
              value={newNav.sortOrder}
              onChange={(e) => setNewNav({ ...newNav, sortOrder: Number(e.target.value) })}
              className="border px-2 py-2"
            />
            <button type="submit" className="bg-neutral-900 px-3 py-2 text-white uppercase">
              Add Link
            </button>
          </form>

          <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
            {navItems.map((n) => (
              <div key={n.id} className="flex items-center justify-between border p-2">
                <span>
                  <span className="font-mono uppercase text-neutral-400">[{n.location}]</span>{" "}
                  {n.label} → {n.href} (Order {n.sort_order})
                </span>
                <button
                  onClick={() =>
                    postCustomize({ action: "delete_nav", id: n.id }, "Navigation item removed")
                  }
                  className="text-red-600 underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === "pages" && (
        <section className="space-y-4 rounded border bg-white p-6 text-xs">
          <h2 className="text-sm font-semibold uppercase">
            Footer, Contact, Social Links & Legal Pages
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-medium">Contact Email</label>
              <input
                value={config.contact.email}
                onChange={(e) =>
                  setConfig({ ...config, contact: { ...config.contact, email: e.target.value } })
                }
                className="mt-1 w-full border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium">Contact Phone</label>
              <input
                value={config.contact.phone}
                onChange={(e) =>
                  setConfig({ ...config, contact: { ...config.contact, phone: e.target.value } })
                }
                className="mt-1 w-full border px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium">Studio / Store Address</label>
              <input
                value={config.contact.address}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    contact: { ...config.contact, address: e.target.value },
                  })
                }
                className="mt-1 w-full border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium">Instagram URL</label>
              <input
                value={config.social.instagram}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    social: { ...config.social, instagram: e.target.value },
                  })
                }
                className="mt-1 w-full border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium">Footer Copyright</label>
              <input
                value={config.footer.copyrightText}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    footer: { ...config.footer, copyrightText: e.target.value },
                  })
                }
                className="mt-1 w-full border px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium">Footer About Blurb</label>
              <textarea
                rows={2}
                value={config.footer.aboutBlurb}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    footer: { ...config.footer, aboutBlurb: e.target.value },
                  })
                }
                className="mt-1 w-full border px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium">About Page Body</label>
              <textarea
                rows={3}
                value={config.pages.aboutBody}
                onChange={(e) =>
                  setConfig({ ...config, pages: { ...config.pages, aboutBody: e.target.value } })
                }
                className="mt-1 w-full border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium">Shipping Policy</label>
              <textarea
                rows={3}
                value={config.pages.shippingPolicy}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    pages: { ...config.pages, shippingPolicy: e.target.value },
                  })
                }
                className="mt-1 w-full border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium">Return & Exchange Policy</label>
              <textarea
                rows={3}
                value={config.pages.returnPolicy}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    pages: { ...config.pages, returnPolicy: e.target.value },
                  })
                }
                className="mt-1 w-full border px-3 py-2"
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
