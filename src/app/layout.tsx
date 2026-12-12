import type { Metadata } from "next";
import "./globals.css";
import { env } from "@/lib/env";
import { getActiveTheme, getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSiteConfig("published");
  let metadataBase: URL | undefined;
  try {
    metadataBase = new URL(env.appUrl);
  } catch {
    metadataBase = undefined;
  }
  return {
    metadataBase,
    title: config.brand.siteTitle,
    description: config.brand.siteDescription,
    icons: {
      icon: config.brand.faviconUrl || "/images/brand/meh-favicon.svg",
    },
    openGraph: {
      title: config.brand.siteTitle,
      description: config.brand.siteDescription,
      type: "website",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const theme = await getActiveTheme("published");
  const headingFamily = encodeURIComponent(theme.heading_font || "Cormorant Garamond");
  const bodyFamily = encodeURIComponent(theme.body_font || "Inter");
  const googleFontsUrl = `https://fonts.googleapis.com/css2?family=${headingFamily}:wght@400;500;600;700&family=${bodyFamily}:wght@400;500;600;700&display=swap`;

  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={googleFontsUrl} />
      </head>
      <body
        style={
          {
            "--brand-primary": theme.primary_color,
            "--brand-secondary": theme.secondary_color,
            "--brand-bg": theme.background_color,
            "--brand-surface": theme.surface_color,
            "--brand-text": theme.text_color,
            "--brand-accent": theme.accent_color,
            "--font-heading": `'${theme.heading_font}', Georgia, serif`,
            "--font-body": `'${theme.body_font}', -apple-system, BlinkMacSystemFont, sans-serif`,
          } as React.CSSProperties
        }
        className="min-h-screen antialiased selection:bg-neutral-900 selection:text-white"
      >
        {children}
      </body>
    </html>
  );
}
