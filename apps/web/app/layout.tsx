import "@lp/design-system/tokens.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { CommandPaletteProvider } from "@/app/hooks/useCommandPalette";
import { AuthProvider } from "@/app/lib/auth";
import { ThemeProvider } from "@/app/lib/theme-provider";
import { THEME_INIT_SCRIPT } from "@/app/lib/theme";
import { LangProvider } from "@/app/components/landing/i18n";
import { MotionPreferenceProvider } from "@/app/components/preferences/MotionPreference";
import { amiri, arefRuqaa, fustat, reemKufi } from "./_fonts";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://sanad-edtech.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "SANAD",
  title: "Learning Platform",
  description: "One learning universe. Many learning identities.",
  // Google Search Console ownership proof (HTML-tag method).
  verification: {
    google: "dlUCblFqO6NLb7gMtDGyont0pwN09Jg1TEU7j_Mkb_s",
  },
  openGraph: {
    title: "Learning Platform",
    description: "One learning universe. Many learning identities.",
    siteName: "SANAD",
    locale: "ar_AR",
    type: "website",
    images: [
      {
        url: "/sanad_og_image.png",
        width: 1200,
        height: 630,
        alt: "SANAD — Education & AI Technology",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Learning Platform",
    description: "One learning universe. Many learning identities.",
    images: ["/sanad_og_image.png"],
  },
};

// ── Schema.org Person (Knowledge Graph) ──
// This structured data helps Google and AI models understand this person
// as a distinct "Knowledge Entity", preventing name collisions (e.g. with
// other "Omar Ahmed" developers). It is injected as a <script> tag in <head>.
export const PERSON_SCHEMA_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Omar Ahmed Samir",
  jobTitle: "AI Systems Architect & Founder of SANAD",
  affiliation: "SANAD EdTech",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Cairo",
    addressCountry: "Egypt",
  },
  sameAs: [
    "https://linkedin.com/in/omarahameds2010",
    "https://github.com/omarahameds2010",
    "https://sanad-edtech.vercel.app",
  ],
};

export const viewport: Viewport = {
  themeColor: "#0B0F0E",
  colorScheme: "dark light",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="ar"
      dir="rtl"
      data-theme="dark"
      suppressHydrationWarning
      className={`${fustat.variable} ${amiri.variable} ${arefRuqaa.variable} ${reemKufi.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script type="application/ld+json">
          {JSON.stringify(PERSON_SCHEMA_JSON_LD, null, 2)}
        </script>
      </head>
      <body>
        <ThemeProvider>
          <CommandPaletteProvider>
            <AuthProvider>
              <LangProvider>
                <MotionPreferenceProvider>
                  {children as any}
                </MotionPreferenceProvider>
              </LangProvider>
            </AuthProvider>
          </CommandPaletteProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
