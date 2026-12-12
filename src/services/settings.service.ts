import { executeSql, queryOne, queryRows, withTransaction } from "@/db/pool";
import { DEFAULT_WEBSITE_SETTINGS } from "@/db/seed";
import { revalidateStorefrontPaths } from "@/lib/cache";
import { safeJsonParse } from "@/lib/format";
import { recordAdminAudit } from "@/services/audit.service";

export type SiteConfig = typeof DEFAULT_WEBSITE_SETTINGS;

export interface ThemeConfig {
  id: number;
  name: string;
  theme_mode: "light" | "dark" | "editorial";
  primary_color: string;
  secondary_color: string;
  background_color: string;
  surface_color: string;
  text_color: string;
  accent_color: string;
  heading_font: string;
  body_font: string;
  border_radius: string;
}

export interface HomepageSectionRecord {
  id: number;
  section_key: string;
  section_type: string;
  heading: string;
  subheading: string | null;
  button_label: string | null;
  button_href: string | null;
  config_json: Record<string, unknown>;
  draft_config_json: Record<string, unknown>;
  sort_order: number;
  is_visible: number;
  draft_is_visible: number;
  starts_at: string | null;
  ends_at: string | null;
}

export interface NavigationItemRecord {
  id: number;
  location: "header" | "footer_shop" | "footer_company" | "footer_legal";
  label: string;
  href: string;
  sort_order: number;
  is_visible: number;
  open_in_new_tab: number;
}

export interface BannerRecord {
  id: number;
  placement: "hero" | "promo" | "popup" | "category";
  title: string;
  subtitle: string | null;
  badge_text: string | null;
  image_url: string;
  mobile_image_url: string | null;
  cta_label: string | null;
  cta_href: string | null;
  sort_order: number;
  is_active: number;
  starts_at: string | null;
  ends_at: string | null;
}

function deepMerge<T extends Record<string, any>>(base: T, patch: Record<string, any>): T {
  const out: Record<string, any> = { ...base };
  for (const [key, val] of Object.entries(patch)) {
    if (
      val !== null &&
      typeof val === "object" &&
      !Array.isArray(val) &&
      typeof out[key] === "object" &&
      out[key] !== null &&
      !Array.isArray(out[key])
    ) {
      out[key] = deepMerge(out[key], val);
    } else if (val !== undefined) {
      out[key] = val;
    }
  }
  return out as T;
}

export async function getSiteConfig(mode: "published" | "draft" = "published"): Promise<SiteConfig> {
  try {
    const row = await queryOne<{
      draft_value_json: unknown;
      published_value_json: unknown;
    }>("SELECT draft_value_json, published_value_json FROM website_settings WHERE setting_key = 'site_config' LIMIT 1");
    if (!row) return DEFAULT_WEBSITE_SETTINGS;
    const raw = mode === "draft" ? row.draft_value_json : row.published_value_json;
    const parsed = safeJsonParse<Partial<SiteConfig>>(raw, {});
    return deepMerge(DEFAULT_WEBSITE_SETTINGS, parsed);
  } catch {
    return DEFAULT_WEBSITE_SETTINGS;
  }
}

export async function getActiveTheme(mode: "published" | "draft" = "published"): Promise<ThemeConfig> {
  const fallback: ThemeConfig = {
    id: 1,
    name: "Editorial Light",
    theme_mode: "light",
    primary_color: "#111111",
    secondary_color: "#C8B9A6",
    background_color: "#FAF9F6",
    surface_color: "#FFFFFF",
    text_color: "#141414",
    accent_color: "#8C7A6B",
    heading_font: "Cormorant Garamond",
    body_font: "Inter",
    border_radius: "0px",
  };
  try {
    const col = mode === "draft" ? "is_draft" : "is_active";
    let row = await queryOne<ThemeConfig>(
      `SELECT * FROM theme_settings WHERE ${col} = 1 LIMIT 1`
    );
    if (!row) {
      row = await queryOne<ThemeConfig>(
        "SELECT * FROM theme_settings WHERE is_active = 1 LIMIT 1"
      );
    }
    return row ?? fallback;
  } catch {
    return fallback;
  }
}

export async function listThemes(): Promise<ThemeConfig[]> {
  return queryRows<ThemeConfig>("SELECT * FROM theme_settings ORDER BY id ASC");
}

export async function getNavigationItems(mode: "published" | "draft" = "published") {
  try {
    return await queryRows<NavigationItemRecord>(
      `SELECT * FROM navigation_items
       WHERE is_visible = 1 AND is_draft = ?
       ORDER BY location ASC, sort_order ASC, id ASC`,
      [mode === "draft" ? 1 : 0]
    ).then(async (rows) => {
      if (rows.length === 0 && mode === "draft") {
        return queryRows<NavigationItemRecord>(
          "SELECT * FROM navigation_items WHERE is_visible = 1 AND is_draft = 0 ORDER BY location ASC, sort_order ASC, id ASC"
        );
      }
      return rows;
    });
  } catch {
    return [];
  }
}

export async function listAllNavigationItems() {
  return queryRows<NavigationItemRecord>(
    "SELECT * FROM navigation_items ORDER BY is_draft ASC, location ASC, sort_order ASC, id ASC"
  );
}

export async function getActiveBanners(placement?: BannerRecord["placement"]): Promise<BannerRecord[]> {
  try {
    const params: unknown[] = [];
    let where =
      "is_active = 1 AND (starts_at IS NULL OR starts_at <= NOW()) AND (ends_at IS NULL OR ends_at >= NOW())";
    if (placement) {
      where += " AND placement = ?";
      params.push(placement);
    }
    return await queryRows<BannerRecord>(
      `SELECT * FROM banners WHERE ${where} ORDER BY sort_order ASC, id ASC`,
      params
    );
  } catch {
    return [];
  }
}

export async function listAllBanners(): Promise<BannerRecord[]> {
  return queryRows<BannerRecord>("SELECT * FROM banners ORDER BY placement ASC, sort_order ASC, id ASC");
}

export async function getHomepageSections(mode: "published" | "draft" = "published"): Promise<HomepageSectionRecord[]> {
  try {
    const visCol = mode === "draft" ? "draft_is_visible" : "is_visible";
    const rows = await queryRows<any>(
      `SELECT * FROM homepage_sections
       WHERE ${visCol} = 1
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY sort_order ASC, id ASC`
    );
    return rows.map((r) => ({
      ...r,
      config_json: safeJsonParse(r.config_json, {}),
      draft_config_json: safeJsonParse(r.draft_config_json, {}),
    }));
  } catch {
    return [];
  }
}

export async function listAllHomepageSections(): Promise<HomepageSectionRecord[]> {
  const rows = await queryRows<any>(
    "SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC"
  );
  return rows.map((r) => ({
    ...r,
    config_json: safeJsonParse(r.config_json, {}),
    draft_config_json: safeJsonParse(r.draft_config_json, {}),
  }));
}

export async function updateSiteConfig(params: {
  patch: Record<string, unknown>;
  adminUserId: number;
  publishImmediately?: boolean;
}): Promise<SiteConfig> {
  const currentDraft = await getSiteConfig("draft");
  const updated = deepMerge(currentDraft, params.patch);
  const json = JSON.stringify(updated);

  if (params.publishImmediately) {
    await executeSql(
      `INSERT INTO website_settings (setting_key, draft_value_json, published_value_json, updated_by, published_by, published_at)
       VALUES ('site_config', ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         draft_value_json = VALUES(draft_value_json),
         published_value_json = VALUES(published_value_json),
         updated_by = VALUES(updated_by),
         published_by = VALUES(published_by),
         published_at = NOW()`,
      [json, json, params.adminUserId, params.adminUserId]
    );
    revalidateStorefrontPaths(["/about", "/contact", "/faq", "/shipping-policy", "/return-policy", "/privacy-policy", "/terms"]);
  } else {
    await executeSql(
      `INSERT INTO website_settings (setting_key, draft_value_json, published_value_json, updated_by)
       VALUES ('site_config', ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         draft_value_json = VALUES(draft_value_json),
         updated_by = VALUES(updated_by)`,
      [json, JSON.stringify(await getSiteConfig("published")), params.adminUserId]
    );
  }

  await recordAdminAudit({
    adminUserId: params.adminUserId,
    action: params.publishImmediately ? "settings.publish" : "settings.draft_update",
    entityType: "website_settings",
    entityId: "site_config",
    details: { patchKeys: Object.keys(params.patch) },
  });

  return updated;
}

export async function publishWebsiteDrafts(adminUserId: number): Promise<void> {
  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE website_settings
       SET published_value_json = draft_value_json, published_by = ?, published_at = NOW()
       WHERE setting_key = 'site_config'`,
      [adminUserId]
    );

    const [[draftTheme]] = await conn.query<any[]>(
      "SELECT id FROM theme_settings WHERE is_draft = 1 LIMIT 1"
    );
    if (draftTheme) {
      await conn.execute("UPDATE theme_settings SET is_active = 0");
      await conn.execute("UPDATE theme_settings SET is_active = 1, is_draft = 0 WHERE id = ?", [
        draftTheme.id,
      ]);
    }

    await conn.execute(
      `UPDATE homepage_sections
       SET config_json = COALESCE(draft_config_json, config_json),
           is_visible = draft_is_visible,
           published_at = NOW()`
    );
  });

  await recordAdminAudit({
    adminUserId,
    action: "customize.publish_all",
    entityType: "website_settings",
    entityId: "all",
  });
  revalidateStorefrontPaths(["/about", "/contact", "/faq", "/shipping-policy", "/return-policy"]);
}

export async function setThemeColorsOrMode(params: {
  themeMode?: "light" | "dark" | "editorial";
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  surfaceColor?: string;
  textColor?: string;
  accentColor?: string;
  headingFont?: string;
  bodyFont?: string;
  adminUserId: number;
  publishImmediately?: boolean;
}): Promise<ThemeConfig> {
  if (params.themeMode) {
    const preset = await queryOne<ThemeConfig>(
      "SELECT * FROM theme_settings WHERE theme_mode = ? ORDER BY id ASC LIMIT 1",
      [params.themeMode]
    );
    if (preset) {
      if (params.publishImmediately) {
        await executeSql("UPDATE theme_settings SET is_active = 0");
        await executeSql("UPDATE theme_settings SET is_active = 1, is_draft = 0 WHERE id = ?", [
          preset.id,
        ]);
      } else {
        await executeSql("UPDATE theme_settings SET is_draft = 0");
        await executeSql("UPDATE theme_settings SET is_draft = 1 WHERE id = ?", [preset.id]);
      }
    }
  }

  const active = await getActiveTheme(params.publishImmediately ? "published" : "draft");
  const updates: string[] = [];
  const vals: unknown[] = [];
  if (params.primaryColor) {
    updates.push("primary_color = ?");
    vals.push(params.primaryColor);
  }
  if (params.secondaryColor) {
    updates.push("secondary_color = ?");
    vals.push(params.secondaryColor);
  }
  if (params.backgroundColor) {
    updates.push("background_color = ?");
    vals.push(params.backgroundColor);
  }
  if (params.surfaceColor) {
    updates.push("surface_color = ?");
    vals.push(params.surfaceColor);
  }
  if (params.textColor) {
    updates.push("text_color = ?");
    vals.push(params.textColor);
  }
  if (params.accentColor) {
    updates.push("accent_color = ?");
    vals.push(params.accentColor);
  }
  if (params.headingFont) {
    updates.push("heading_font = ?");
    vals.push(params.headingFont);
  }
  if (params.bodyFont) {
    updates.push("body_font = ?");
    vals.push(params.bodyFont);
  }

  if (updates.length > 0) {
    vals.push(active.id);
    await executeSql(`UPDATE theme_settings SET ${updates.join(", ")} WHERE id = ?`, vals);
  }

  await recordAdminAudit({
    adminUserId: params.adminUserId,
    action: "theme.update",
    entityType: "theme_settings",
    entityId: active.id,
    details: params as unknown as Record<string, unknown>,
  });

  if (params.publishImmediately) {
    revalidateStorefrontPaths();
  }
  return getActiveTheme(params.publishImmediately ? "published" : "draft");
}

export async function upsertHomepageSection(params: {
  id?: number;
  sectionKey: string;
  sectionType: string;
  heading: string;
  subheading?: string | null;
  buttonLabel?: string | null;
  buttonHref?: string | null;
  config?: Record<string, unknown>;
  sortOrder?: number;
  isVisible?: boolean;
  publishImmediately?: boolean;
  adminUserId: number;
}) {
  const cfg = JSON.stringify(params.config ?? {});
  const vis = params.isVisible === false ? 0 : 1;

  if (params.id) {
    await executeSql(
      `UPDATE homepage_sections
       SET heading = ?, subheading = ?, button_label = ?, button_href = ?,
           draft_config_json = ?, draft_is_visible = ?, sort_order = COALESCE(?, sort_order)
           ${params.publishImmediately ? ", config_json = ?, is_visible = ?, published_at = NOW()" : ""}
       WHERE id = ?`,
      params.publishImmediately
        ? [
            params.heading,
            params.subheading ?? null,
            params.buttonLabel ?? null,
            params.buttonHref ?? null,
            cfg,
            vis,
            params.sortOrder ?? null,
            cfg,
            vis,
            params.id,
          ]
        : [
            params.heading,
            params.subheading ?? null,
            params.buttonLabel ?? null,
            params.buttonHref ?? null,
            cfg,
            vis,
            params.sortOrder ?? null,
            params.id,
          ]
    );
  } else {
    await executeSql(
      `INSERT INTO homepage_sections (
        section_key, section_type, heading, subheading, button_label, button_href,
        config_json, draft_config_json, sort_order, is_visible, draft_is_visible, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${params.publishImmediately ? "NOW()" : "NULL"})
      ON DUPLICATE KEY UPDATE
        heading = VALUES(heading),
        subheading = VALUES(subheading),
        button_label = VALUES(button_label),
        button_href = VALUES(button_href),
        draft_config_json = VALUES(draft_config_json),
        draft_is_visible = VALUES(draft_is_visible),
        sort_order = VALUES(sort_order)
        ${params.publishImmediately ? ", config_json = VALUES(config_json), is_visible = VALUES(is_visible), published_at = NOW()" : ""}`,
      [
        params.sectionKey,
        params.sectionType,
        params.heading,
        params.subheading ?? null,
        params.buttonLabel ?? null,
        params.buttonHref ?? null,
        cfg,
        cfg,
        params.sortOrder ?? 99,
        params.publishImmediately ? vis : 0,
        vis,
      ]
    );
  }

  await recordAdminAudit({
    adminUserId: params.adminUserId,
    action: "homepage_section.upsert",
    entityType: "homepage_sections",
    entityId: params.sectionKey,
  });
  if (params.publishImmediately) revalidateStorefrontPaths();
}
