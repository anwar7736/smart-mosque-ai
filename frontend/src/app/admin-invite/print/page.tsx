import QrPrintPage from '../../../components/mosque/QrPrintPage';

export default async function AdminInvitePrintPage({
  searchParams,
}: {
  searchParams: Promise<{ mosque?: string; token?: string; name?: string }>;
}) {
  const { mosque = '', token = '', name = 'Mosque administrator' } = await searchParams;
  const targetPath = `/admin-invite?mosque=${encodeURIComponent(mosque)}&token=${encodeURIComponent(token)}`;
  return (
    <QrPrintPage
      eyebrow="Private account setup"
      title={name}
      description="Scan to securely set up the first administrator account for this mosque."
      targetPath={targetPath}
    />
  );
}
