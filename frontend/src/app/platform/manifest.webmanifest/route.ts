import { createPanelManifest } from '../../../lib/panel-manifest';
import type { MetadataRoute } from 'next';

export async function GET() {
  const manifest: MetadataRoute.Manifest = createPanelManifest({
    id: '/platform/platform-admin-app',
    name: 'স্মার্ট মসজিদএআই প্ল্যাটফর্ম অ্যাডমিন',
    shortName: 'প্ল্যাটফর্ম অ্যাডমিন',
    startUrl: '/platform/?pwa_app=platform-admin',
    scope: '/platform/',
    manifestUrl: '/platform/manifest.webmanifest',
    description: 'স্মার্ট মসজিদএআই প্ল্যাটফর্ম প্রশাসন প্যানেল।',
    themeColor: '#0f172a',
  });

  return new Response(JSON.stringify(manifest), {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/manifest+json; charset=utf-8',
    },
  });
}
