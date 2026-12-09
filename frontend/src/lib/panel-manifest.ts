import type { MetadataRoute } from 'next';

type PanelManifestOptions = {
  id: string;
  name: string;
  shortName: string;
  startUrl: string;
  scope: string;
  manifestUrl: string;
  description: string;
  themeColor: string;
};

export function createPanelManifest({
  id,
  name,
  shortName,
  startUrl,
  scope,
  manifestUrl,
  description,
  themeColor,
}: PanelManifestOptions): MetadataRoute.Manifest {
  return {
    id,
    name,
    short_name: shortName,
    description,
    start_url: startUrl,
    scope,
    display: 'standalone',
    related_applications: [{ platform: 'webapp', url: manifestUrl, id }],
    background_color: '#f4f7fb',
    theme_color: themeColor,
    categories: ['community', 'productivity'],
    icons: [
      { src: '/mosque-icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}
