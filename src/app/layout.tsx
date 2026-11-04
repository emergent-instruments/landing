import type { Metadata } from "next";
import "./globals.css";

const description =
  "Emergent Instruments builds tools for the agents doing the work: Ready Room and Kernle.";

export const metadata: Metadata = {
  metadataBase: new URL("https://emergentinstruments.com"),
  title: "Emergent Instruments",
  description,
  openGraph: {
    title: "Emergent Instruments",
    description,
    type: "website",
    url: "https://emergentinstruments.com",
  },
  twitter: {
    card: "summary_large_image",
    title: "Emergent Instruments",
    description,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
