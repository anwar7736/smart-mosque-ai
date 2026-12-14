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
        <h1 id="landing-title">আপনার মসজিদ পরিচালনা করুন এক জায়গা থেকে</h1>
        <p className="auth-description">
          আপনার মসজিদের ওয়ার্কস্পেসে সদস্য, জামাত, অনুষ্ঠান ও অনুদান পরিচালনা করুন।
        </p>
        <Link className="btn btn-success auth-submit grid place-items-center" href="/signup">
          মসজিদ ওয়ার্কস্পেস তৈরি করুন
        </Link>
        <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
          আগে থেকেই ওয়ার্কস্পেস আছে? খুলুন <code>/t/your-mosque</code>
        </p>
        <p className="mt-3 text-center text-sm text-[var(--text-secondary)]">
          সদস্য? <Link className="font-semibold text-[var(--accent-strong)] hover:underline" href="/login">ব্যবহারকারী লগইন</Link>
        </p>
      </section>
    </main>
  );
}
