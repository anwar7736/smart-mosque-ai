import AdminInviteForm from '../../components/auth/AdminInviteForm';

export default async function AdminInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ mosque?: string; token?: string }>;
}) {
  const { mosque = '', token = '' } = await searchParams;
  return <AdminInviteForm mosque={mosque} token={token} />;
}
