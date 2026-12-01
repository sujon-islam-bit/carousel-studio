import "./globals.css";

export const metadata = {
  title: "Carousel Studio — @thealgorithm.ai",
  description: "Private carousel template tool for @thealgorithm.ai",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
