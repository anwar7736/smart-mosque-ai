import { getToken } from 'next-auth/jwt';
import { NextResponse, type NextRequest } from 'next/server';
import { demoPreviewEnabled } from './lib/demo-preview';
import { IMPERSONATION_COOKIE } from './lib/impersonation-cookie';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const tenantMatch = pathname.match(/^\/t\/([^/]+)(\/.*)?$/);
  const isPlatformRoute = pathname === '/platform' || pathname.startsWith('/platform/');
  const isRootAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  if (isRootAdminRoute) {
    const target = pathname === '/admin/login' ? '/platform/login' : '/platform';
    return NextResponse.redirect(new URL(target, request.url));
  }
  if (
    isPlatformRoute
    && ![
      '/platform',
      '/platform/login',
      '/platform/forgot-password',
      '/platform/backups',
      '/platform/manifest.webmanifest',
    ].includes(pathname)
  ) {
    return NextResponse.redirect(new URL('/platform', request.url));
  }
  if (pathname === '/signup' || pathname === '/member-signup') {
    return NextResponse.redirect(new URL('/', request.url));
  }
  if (!tenantMatch && !isPlatformRoute) return NextResponse.next();

  const tenantSlug = tenantMatch ? decodeURIComponent(tenantMatch[1]) : null;
  const tenantBasePath = tenantMatch ? `/t/${tenantMatch[1]}` : '';
  const tenantPath = tenantMatch ? tenantMatch[2] || '/' : pathname;
  const isAdminRoute = isPlatformRoute || tenantPath === '/admin' || tenantPath.startsWith('/admin/');
  const isPublicTenantPath = tenantMatch && (
    tenantPath === '/login' ||
    tenantPath === '/email_verification' ||
    tenantPath === '/otp_verification' ||
    tenantPath === '/reset_password'
  );
  const isPublicPlatformPath = isPlatformRoute && (
    pathname === '/platform/login' ||
    pathname === '/platform/forgot-password' ||
    pathname === '/platform/manifest.webmanifest'
  );

  if (isPublicTenantPath || isPublicPlatformPath) return NextResponse.next();
  if (tenantMatch && !isAdminRoute && demoPreviewEnabled) return NextResponse.next();

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });
  const impersonationToken = tenantMatch
    ? await getToken({
        req: request,
        secret: process.env.NEXTAUTH_SECRET,
        cookieName: IMPERSONATION_COOKIE,
      })
    : null;
  const expectedRole = isPlatformRoute ? 'platform_admin' : isAdminRoute ? 'admin' : 'user';
  if (
    tenantMatch &&
    impersonationToken?.role === expectedRole &&
    impersonationToken.tenantSlug === tenantSlug &&
    typeof impersonationToken.impersonationId === 'number'
  ) {
    return NextResponse.next();
  }
  if (
    token?.role === expectedRole &&
    (
      isPlatformRoute ||
      (tenantSlug ? token.tenantSlug === tenantSlug : isRootAdminRoute && typeof token.tenantSlug === 'string')
    )
  ) {
    return NextResponse.next();
  }
  if (
    tenantMatch
    && (token?.role === 'admin' || token?.role === 'user')
    && token.tenantSlug === tenantSlug
  ) {
    return NextResponse.next();
  }

  const signInPath = isPlatformRoute
    ? '/platform/login'
    : isRootAdminRoute
      ? '/admin/login'
      : '/login';
  const signInUrl = new URL(signInPath, request.url);
  signInUrl.searchParams.set('callbackUrl', tenantMatch ? `${tenantBasePath}${tenantPath}` : pathname);
  const pwaApp = request.nextUrl.searchParams.get('pwa_app');
  if (pwaApp && ['mosque-member', 'mosque-admin', 'platform-admin'].includes(pwaApp)) {
    signInUrl.searchParams.set('pwa_app', pwaApp);
  }
  return NextResponse.redirect(signInUrl);
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/t/:path*',
    '/platform/:path*',
    '/platform',
    '/signup',
    '/member-signup',
  ],
};
