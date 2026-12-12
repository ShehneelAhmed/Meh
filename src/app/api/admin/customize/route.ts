import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { revalidateStorefrontPaths } from "@/lib/cache";
import { apiErrorResponse } from "@/lib/errors";
import { recordAdminAudit } from "@/services/audit.service";
import {
  getActiveTheme,
  getSiteConfig,
  listAllBanners,
  listAllHomepageSections,
  listAllNavigationItems,
  listThemes,
  publishWebsiteDrafts,
  setThemeColorsOrMode,
  updateSiteConfig,
  upsertHomepageSection,
} from "@/services/settings.service";

export async function GET() {
  try {
    await requireAdmin("customize.read");
    const [draftConfig, publishedConfig, draftTheme, themes, sections, banners, navigation] =
      await Promise.all([
        getSiteConfig("draft"),
        getSiteConfig("published"),
        getActiveTheme("draft"),
        listThemes(),
        listAllHomepageSections(),
        listAllBanners(),
        listAllNavigationItems(),
      ]);

    return NextResponse.json({
      draftConfig,
      publishedConfig,
      draftTheme,
      themes,
      sections,
      banners,
      navigation,
    });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const CustomizeActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save_config"),
    patch: z.record(z.any()),
    publishImmediately: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("publish_all"),
  }),
  z.object({
    action: z.literal("save_theme"),
    themeMode: z.enum(["light", "dark", "editorial"]).optional(),
    primaryColor: z.string().optional(),
    secondaryColor: z.string().optional(),
    backgroundColor: z.string().optional(),
    surfaceColor: z.string().optional(),
    textColor: z.string().optional(),
    accentColor: z.string().optional(),
    headingFont: z.string().optional(),
    bodyFont: z.string().optional(),
    publishImmediately: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("upsert_section"),
    id: z.number().int().positive().optional(),
    sectionKey: z.string().min(2),
    sectionType: z.string().min(2),
    heading: z.string().min(1),
    subheading: z.string().nullable().optional(),
    buttonLabel: z.string().nullable().optional(),
    buttonHref: z.string().nullable().optional(),
    config: z.record(z.any()).optional(),
    sortOrder: z.number().int().optional(),
    isVisible: z.boolean().default(true),
    publishImmediately: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("delete_section"),
    id: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("reorder_sections"),
    orderedIds: z.array(z.number().int().positive()),
  }),
  z.object({
    action: z.literal("upsert_banner"),
    id: z.number().int().positive().optional(),
    placement: z.enum(["hero", "promo", "popup", "category"]),
    title: z.string().min(1),
    subtitle: z.string().nullable().optional(),
    badgeText: z.string().nullable().optional(),
    imageUrl: z.string().min(1),
    ctaLabel: z.string().nullable().optional(),
    ctaHref: z.string().nullable().optional(),
    sortOrder: z.number().int().default(0),
    isActive: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("delete_banner"),
    id: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("upsert_nav"),
    id: z.number().int().positive().optional(),
    location: z.enum(["header", "footer_shop", "footer_company", "footer_legal"]),
    label: z.string().min(1),
    href: z.string().min(1),
    sortOrder: z.number().int().default(0),
    isVisible: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("delete_nav"),
    id: z.number().int().positive(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("customize.write");
    const body = CustomizeActionSchema.parse(await req.json());

    switch (body.action) {
      case "save_config":
        await updateSiteConfig({
          patch: body.patch,
          adminUserId: admin.id,
          publishImmediately: body.publishImmediately,
        });
        break;
      case "publish_all":
        await publishWebsiteDrafts(admin.id);
        break;
      case "save_theme":
        await setThemeColorsOrMode({ ...body, adminUserId: admin.id });
        break;
      case "upsert_section":
        await upsertHomepageSection({ ...body, adminUserId: admin.id });
        break;
      case "delete_section":
        await executeSql("DELETE FROM homepage_sections WHERE id = ?", [body.id]);
        revalidateStorefrontPaths();
        break;
      case "reorder_sections":
        for (let i = 0; i < body.orderedIds.length; i++) {
          await executeSql("UPDATE homepage_sections SET sort_order = ? WHERE id = ?", [
            i + 1,
            body.orderedIds[i],
          ]);
        }
        revalidateStorefrontPaths();
        break;
      case "upsert_banner":
        if (body.id) {
          await executeSql(
            `UPDATE banners SET placement = ?, title = ?, subtitle = ?, badge_text = ?, image_url = ?, cta_label = ?, cta_href = ?, sort_order = ?, is_active = ? WHERE id = ?`,
            [
              body.placement,
              body.title,
              body.subtitle ?? null,
              body.badgeText ?? null,
              body.imageUrl,
              body.ctaLabel ?? null,
              body.ctaHref ?? null,
              body.sortOrder,
              body.isActive ? 1 : 0,
              body.id,
            ]
          );
        } else {
          await executeSql(
            `INSERT INTO banners (placement, title, subtitle, badge_text, image_url, cta_label, cta_href, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              body.placement,
              body.title,
              body.subtitle ?? null,
              body.badgeText ?? null,
              body.imageUrl,
              body.ctaLabel ?? null,
              body.ctaHref ?? null,
              body.sortOrder,
              body.isActive ? 1 : 0,
            ]
          );
        }
        await recordAdminAudit({
          adminUserId: admin.id,
          action: "banner.upsert",
          entityType: "banners",
          entityId: body.id || body.title,
        });
        revalidateStorefrontPaths();
        break;
      case "delete_banner":
        await executeSql("DELETE FROM banners WHERE id = ?", [body.id]);
        revalidateStorefrontPaths();
        break;
      case "upsert_nav":
        if (body.id) {
          await executeSql(
            "UPDATE navigation_items SET location = ?, label = ?, href = ?, sort_order = ?, is_visible = ? WHERE id = ?",
            [body.location, body.label, body.href, body.sortOrder, body.isVisible ? 1 : 0, body.id]
          );
        } else {
          await executeSql(
            "INSERT INTO navigation_items (location, label, href, sort_order, is_visible, is_draft) VALUES (?, ?, ?, ?, ?, 0)",
            [body.location, body.label, body.href, body.sortOrder, body.isVisible ? 1 : 0]
          );
        }
        revalidateStorefrontPaths();
        break;
      case "delete_nav":
        await executeSql("DELETE FROM navigation_items WHERE id = ?", [body.id]);
        revalidateStorefrontPaths();
        break;
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
