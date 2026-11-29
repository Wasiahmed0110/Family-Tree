import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Family Tree',
  description: 'An interactive family tree app: build, explore, and preserve your family history.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

// Apply the saved theme before hydration to avoid a flash
const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('family-tree-theme');
    var theme = stored === 'light' || stored === 'dark'
      ? stored
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    if (theme === 'dark') document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
