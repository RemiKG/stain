import type { Metadata, Viewport } from "next";
import "./globals.css";
import StainDefs from "@/components/StainDefs";
import RegisterSW from "@/components/RegisterSW";

const TITLE = "Stain — on-chain forensics, live & verifiable";
const DESC =
  "Paste any wallet, transaction or ENS name. Stain watches dirty money bloom across the public ledger and come to rest on a U.S. Treasury–sanctioned address — every hop a real Etherscan link you verify yourself.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  applicationName: "Stain",
  manifest: "/manifest.webmanifest",
  metadataBase: new URL("https://stain.app"),
  icons: {
    icon: [{ url: "/favicon.png", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png" }],
  },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Stain" },
  openGraph: {
    title: TITLE,
    description: DESC,
    type: "website",
    images: [{ url: "/og.png", width: 1280, height: 720, alt: "Stain — on-chain forensics" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC, images: ["/og.png"] },
};

export const viewport: Viewport = {
  themeColor: "#14130F",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body>
        <StainDefs />
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
