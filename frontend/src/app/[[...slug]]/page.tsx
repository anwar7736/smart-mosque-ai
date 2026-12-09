import MosquePublicHome from '../../components/mosque/MosquePublicHome';
import { notFound } from 'next/navigation';

export default async function AppPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  if (!slug?.length) {
    return <MosquePublicHome />;
  }
  notFound();
}
