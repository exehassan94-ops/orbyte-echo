import type { ReactNode } from 'react';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/antonio';
import './shell.css';
import './public.css';
import { Navigation, Footer } from './frame';
const title = 'Orbyte Echo | Find. Call. Close.';
const description =
  'Explore Orbyte Echo, an AI sales automation platform for Indian businesses. Try a simulated conversation in English, Hindi or Hinglish.';
export const metadata = {
  title,
  description,
  openGraph: { title, description, siteName: 'Orbyte Echo', type: 'website' },
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" id="top">
      <body>
        <Navigation />
        {children}
        <Footer />
      </body>
    </html>
  );
}
