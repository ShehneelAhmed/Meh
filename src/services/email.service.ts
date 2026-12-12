import { queryOne } from "@/db/pool";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailAdapter {
  send(msg: EmailMessage): Promise<{ delivered: boolean; provider: string; messageId?: string }>;
}

class LogEmailAdapter implements EmailAdapter {
  async send(msg: EmailMessage) {
    logger.info("Email dispatched (log adapter)", {
      to: msg.to,
      subject: msg.subject,
    });
    return { delivered: true, provider: "log", messageId: `log-${Date.now()}` };
  }
}

class ResendEmailAdapter implements EmailAdapter {
  async send(msg: EmailMessage) {
    if (!env.email.resendApiKey) {
      return new LogEmailAdapter().send(msg);
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.email.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.email.from,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      logger.error("Resend email failed", { status: res.status, errText });
      return { delivered: false, provider: "resend" };
    }
    const data = (await res.json()) as { id?: string };
    return { delivered: true, provider: "resend", messageId: data.id };
  }
}

export function getEmailAdapter(): EmailAdapter {
  if (env.email.provider === "resend") {
    return new ResendEmailAdapter();
  }
  return new LogEmailAdapter();
}

export async function sendTemplateEmail(
  templateKey: string,
  to: string,
  variables: Record<string, string>
) {
  const tpl = await queryOne<{
    subject: string | null;
    body_template: string;
    is_active: number;
  }>(
    "SELECT subject, body_template, is_active FROM notification_templates WHERE template_key = ? LIMIT 1",
    [templateKey]
  );
  if (!tpl || !tpl.is_active) return { delivered: false, provider: "disabled" };

  let subject = tpl.subject || "Update from meh.";
  let body = tpl.body_template;
  for (const [k, v] of Object.entries(variables)) {
    const token = `{{${k}}}`;
    subject = subject.split(token).join(v);
    body = body.split(token).join(v);
  }

  return getEmailAdapter().send({
    to,
    subject,
    text: body,
    html: `<div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 32px; background: #FAF9F6; color: #141414;"><h2 style="margin-top:0;">${variables.brand_name || "meh."}</h2><p style="font-family: sans-serif; line-height: 1.6;">${body}</p></div>`,
  });
}
