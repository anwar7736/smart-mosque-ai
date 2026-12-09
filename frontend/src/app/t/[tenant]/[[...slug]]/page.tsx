import type { Metadata } from 'next';
import MosqueWorkspace from '../../../../components/mosque/MosqueWorkspace';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tenant: string; slug?: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const isAdmin = slug?.[0] === 'admin';

  return {
    manifest: isAdmin
      ? '/admin/manifest.webmanifest'
      : '/manifest.json',
  };
}

export default async function TenantAppPage({
  params,
}: {
  params: Promise<{ tenant: string; slug?: string[] }>;
}) {
  const { tenant } = await params;
  return <MosqueWorkspace slug={tenant} />;
}
