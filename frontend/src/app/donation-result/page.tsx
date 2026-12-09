import DonationResult from '../../components/mosque/DonationResult';

export default async function DonationResultPage({
  searchParams,
}: {
  searchParams: Promise<{ tran_id?: string }>;
}) {
  const { tran_id: transactionId } = await searchParams;
  return <DonationResult transactionId={transactionId ?? ''} />;
}
