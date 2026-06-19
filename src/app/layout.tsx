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
