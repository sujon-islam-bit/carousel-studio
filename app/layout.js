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
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
