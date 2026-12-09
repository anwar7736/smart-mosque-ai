import MosquePublicProfile from '../../../components/mosque/MosquePublicProfile';

export default async function MosquePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <MosquePublicProfile slug={slug} />;
}
