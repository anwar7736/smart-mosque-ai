import type { Metadata } from 'next';

export const metadata: Metadata = {
  manifest: '/admin/manifest.webmanifest',
  applicationName: 'স্মার্ট মসজিদ এআই অ্যাডমিন',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'স্মার্ট মসজিদ এআই অ্যাডমিন',
  },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
