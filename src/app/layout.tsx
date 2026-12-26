import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { PwaRegister } from "@/components/pwa/PwaRegister";
import { AppProviders } from "@/components/AppProviders";
import { ConsentAnalytics } from "@/components/analytics/ConsentAnalytics";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const SITE_URL = "https://creativelife.vercel.app";
const SITE_TITLE = "Creative Life — Onde sua rotina vira criação";
const SITE_DESCRIPTION =
  "Agenda, mapa anual de hábitos, metas, leituras, notas limpas e estúdio de conteúdo em uma interface minimalista sincronizada na nuvem.";
const OG_IMAGES = [
  {
    url: "/og-preview-v2.png",
    width: 1200,
    height: 630,
    alt: "Painel do aplicativo Creative Life",
  },
];

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s | Creative Life",
  },
  description: SITE_DESCRIPTION,
  applicationName: "Creative Life",
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: SITE_URL,
    siteName: "Creative Life",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: OG_IMAGES,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: OG_IMAGES,
  },
  robots: {
    index: true,
    follow: true,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Creative Life",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [{ url: "/logo-icon.png", type: "image/png", sizes: "128x128" }],
    apple: [
      { url: "/icons/apple-touch-icon.png", type: "image/png", sizes: "180x180" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#1A0B3B",
  colorScheme: "dark light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('creative-life:theme');var m=(t==='light'||t==='dark')?t:'dark';var r=document.documentElement;r.dataset.theme=m;r.classList.toggle('dark',m==='dark');r.classList.toggle('light',m==='light');}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      data-theme="dark"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${inter.variable} dark h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-transparent text-[var(--text-primary)] font-sans selection:bg-[#B8FF00] selection:text-[#09090B]">
        <PwaRegister />
        <AppProviders>
          {children}
          <ConsentAnalytics />
        </AppProviders>
      </body>
    </html>
  );
}
