'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import LoadingScreen from '../LoadingScreen';

export default function MemberLanding() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const memberTenant = session?.user?.role === 'user' ? session.user.tenantSlug : undefined;

  useEffect(() => {
    if (status === 'authenticated' && memberTenant) {
      router.replace(`/t/${encodeURIComponent(memberTenant)}`);
    }
  }, [memberTenant, router, status]);

  if (status === 'loading' || (status === 'authenticated' && memberTenant)) {
    return <LoadingScreen />;
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="landing-title">
        <div className="auth-brand" aria-hidden="true">C</div>
        <p className="auth-eyebrow">Smart MosqueAI</p>
        <h1 id="landing-title">Run your canteen in one place</h1>
        <p className="auth-description">
          Manage meals, members, orders and statements with a workspace built for your canteen.
        </p>
        <Link className="btn btn-success auth-submit grid place-items-center" href="/signup">
          Create a canteen workspace
        </Link>
        <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
          Already have a workspace? Open <code>/t/your-canteen</code>
        </p>
        <p className="mt-3 text-center text-sm text-[var(--text-secondary)]">
          Member? <Link className="font-semibold text-[var(--accent-strong)] hover:underline" href="/login">User login</Link>
        </p>
      </section>
    </main>
  );
}
