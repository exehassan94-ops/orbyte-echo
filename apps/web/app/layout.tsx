import type { ReactNode } from 'react';
import './shell.css';

const title = 'Orbyte Echo | System status';
export const metadata = {
  title,
  description:
    'Check API connectivity and readiness for Orbyte Echo, the AI Sales Automation Platform from ORBYTE.',
  openGraph: { title, siteName: 'Orbyte Echo' },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
