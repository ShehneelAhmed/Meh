import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryRows } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { env } from "@/lib/env";
import { apiErrorResponse } from "@/lib/errors";
import { getSiteConfig, updateSiteConfig } from "@/services/settings.service";

export async function GET() {
  try {
    await requireAdmin("settings.write");
    const [config, templates, subscribers] = await Promise.all([
      getSiteConfig("published"),
      queryRows("SELECT * FROM notification_templates ORDER BY id ASC"),
      queryRows("SELECT id, email, status, consent_source, subscribed_at FROM newsletter_subscribers ORDER BY subscribed_at DESC LIMIT 100"),
    ]);

    return NextResponse.json({
      config,
      templates,
      subscribers,
      integrationsStatus: {
        geminiConfigured: Boolean(env.geminiApiKey),
        safepayConfigured: Boolean(env.safepay.apiKey && env.safepay.secretKey),
        safepayEnv: env.safepay.env,
        storageProvider: env.storage.provider,
        emailProvider: env.email.provider,
        courierProvider: env.courier.provider,
      },
    });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const SettingsSchema = z.object({
  patch: z.record(z.any()).optional(),
  templateUpdate: z
    .object({
      id: z.number().int().positive(),
      subject: z.string(),
      bodyTemplate: z.string(),
      isActive: z.boolean(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("settings.write");
    const body = SettingsSchema.parse(await req.json());

    if (body.patch) {
      await updateSiteConfig({
        patch: body.patch,
        adminUserId: admin.id,
        publishImmediately: true,
      });
    }

    if (body.templateUpdate) {
      await executeSql(
        "UPDATE notification_templates SET subject = ?, body_template = ?, is_active = ? WHERE id = ?",
        [
          body.templateUpdate.subject,
          body.templateUpdate.bodyTemplate,
          body.templateUpdate.isActive ? 1 : 0,
          body.templateUpdate.id,
        ]
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
