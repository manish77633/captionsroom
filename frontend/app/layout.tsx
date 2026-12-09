import type { Metadata } from 'next';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/inter';
import '@fontsource-variable/instrument-sans';
import './caption-fonts.css';
import './style.css';
import './landing.css';
import './workspace-design.css';
import { Providers } from './providers';
export const metadata:Metadata={title:'Captionroom — Subtitle Studio',description:'Generate, edit and export professional subtitles.'};
export default function Layout({children}:{children:React.ReactNode}) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      {/* Browser extensions can add attributes to the body before React hydrates. */}
      <body suppressHydrationWarning><Providers>{children}</Providers></body>
    </html>
  );
}


