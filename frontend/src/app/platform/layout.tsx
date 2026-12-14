import type { Metadata } from 'next';

export const metadata: Metadata = {
  manifest: '/platform/manifest.webmanifest',
  applicationName: 'স্মার্ট মসজিদএআই প্ল্যাটফর্ম অ্যাডমিন',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'স্মার্ট মসজিদএআই প্ল্যাটফর্ম অ্যাডমিন',
  },
};

export default function PlatformLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
