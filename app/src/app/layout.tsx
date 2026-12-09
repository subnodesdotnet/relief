import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://relief.subnodes.net"),
  openGraph: { type: "website", siteName: "subnodes.net" },
  title: "Relief — image to 3D relief STL",
  description:
    "Turn any image into a 3D relief and download it as an STL file, ready to 3D print. Runs entirely in your browser — nothing is uploaded.",
  applicationName: "Relief",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#171717",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="h-dvh overflow-hidden bg-neutral-900 antialiased">
        {children}
      </body>
    </html>
  );
}
