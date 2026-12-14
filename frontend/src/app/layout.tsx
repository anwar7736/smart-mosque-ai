import type { Metadata, Viewport } from 'next';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../assets/css/globals.css';
import '../assets/css/animate.min.css';
import '../assets/css/fontawesome.css';
import 'react-quill-new/dist/quill.snow.css';
import 'select2/dist/css/select2.min.css';
import './globals.css';
import './mosque.css';
import Providers from './providers';

export const metadata: Metadata = {
  title: 'Smart MosqueAI',
  description: 'মসজিদের সেবা, নামাজের জামাতের সময়সূচি ও কমিউনিটির অনুদান।',
  manifest: '/manifest.json',
  icons: {
    icon: '/mosque-icon.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Smart MosqueAI',
  },
};

export const viewport: Viewport = {
  themeColor: '#0f172a',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="bn-BD" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
