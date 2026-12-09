import { createPanelManifest } from '../../../lib/panel-manifest';
import type { MetadataRoute } from 'next';

export async function GET() {
  const manifest: MetadataRoute.Manifest = createPanelManifest({
    id: '/admin/admin-app',
    name: 'Smart MosqueAI Admin',
    shortName: 'Mosque Admin',
    startUrl: '/admin/?pwa_app=mosque-admin',
    scope: '/admin/',
    manifestUrl: '/admin/manifest.webmanifest',
    description: 'Smart MosqueAI administration panel.',
    themeColor: '#1e293b',
  });

  return new Response(JSON.stringify(manifest), {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/manifest+json; charset=utf-8',
    },
  });
}
