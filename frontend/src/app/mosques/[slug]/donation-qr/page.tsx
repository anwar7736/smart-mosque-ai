import DonationQrPrint from '../../../../components/mosque/DonationQrPrint';

export const dynamic = 'force-dynamic';

export default async function DonationQrPrintPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <DonationQrPrint slug={slug} />;
}
