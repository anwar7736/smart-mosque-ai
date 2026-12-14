import QrPrintPage from '../../../components/mosque/QrPrintPage';

export default async function AdminInvitePrintPage({
  searchParams,
}: {
  searchParams: Promise<{ mosque?: string; token?: string; name?: string }>;
}) {
  const { mosque = '', token = '', name = 'মসজিদ প্রশাসক' } = await searchParams;
  const targetPath = `/admin-invite?mosque=${encodeURIComponent(mosque)}&token=${encodeURIComponent(token)}`;
  return (
    <QrPrintPage
      eyebrow="নিরাপদ অ্যাকাউন্ট সেটআপ"
      title={name}
      description="এই মসজিদের প্রথম প্রশাসক অ্যাকাউন্ট নিরাপদে সেটআপ করতে কোডটি স্ক্যান করুন।"
      targetPath={targetPath}
    />
  );
}
