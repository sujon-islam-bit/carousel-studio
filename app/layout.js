import "./globals.css";

export const metadata = {
  title: "Empire",
  description: "Private carousel template tool for @thealgorithm.ai",
  applicationName: "Empire",
  appleWebApp: {
    capable: true,
    title: "Empire",
    statusBarStyle: "black-translucent",
  },
};

export const viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  // "cover" so env(safe-area-inset-*) reports real values on notched
  // devices / edge-to-edge WebViews; the editor shell pads for it.
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
