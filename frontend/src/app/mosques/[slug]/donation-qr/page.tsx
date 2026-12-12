import DonationQrPrint from '../../../../components/mosque/DonationQrPrint';

export default async function DonationQrPrintPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <DonationQrPrint slug={slug} />;
}
