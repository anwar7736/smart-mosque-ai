import { getToken } from 'next-auth/jwt';
import { NextRequest, NextResponse } from 'next/server';
import { API_BACKEND_URL } from '../../../../lib/server-api-base-url';
import { IMPERSONATION_COOKIE } from '../../../../lib/impersonation-cookie';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const publicGetRoutes = new Set([
  'GetPublicProfileInfo',
  'GetDailyMealItem',
  'GetMealRate',
  'public/tenants',
  'push/vapid-public-key',
  'broadcasting/config',
]);
const publicPostRoutes = new Set([
  'EmailVerification',
  'GetOTPExpiration',
  'OTPVerification',
  'ResetPassword',
  'tenant/register',
  'tenant/register/send-otp',
  'tenant/register/resend-otp',
  'tenant/register/verify-otp',
  'member/register/send-otp',
  'member/register/resend-otp',
  'member/register/verify-otp',
  'member/register',
  'login/tenant-options',
  'auth/tenant-options',
  'auth/platform-login-options',
  'auth/initial-admin-invite/verify',
  'auth/initial-admin-invite/accept',
  'auth/password-reset/send-otp',
  'auth/password-reset/otp-expiration',
  'auth/password-reset/verify-otp',
  'auth/password-reset/reset',
  'platform/login',
  'platform/password-reset/send-otp',
  'platform/password-reset/otp-expiration',
  'platform/password-reset/verify-otp',
  'platform/password-reset/reset',
]);
const allowedMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const method = request.method.toUpperCase();
  const routeKey = path.join('/');
  const isBroadcastAuth = routeKey === 'broadcasting/auth' && method === 'POST';

  if (!path.length || !path.every((segment) => /^[A-Za-z0-9_-]+$/.test(segment))) {
    return NextResponse.json({ message: 'তথ্য পাওয়া যায়নি।' }, { status: 404 });
  }

  if (!allowedMethods.has(method)) {
    return NextResponse.json({ message: 'এই পদ্ধতিতে অনুরোধ করা যাবে না।' }, { status: 405 });
  }

  const isPublic =
    (method === 'GET' && publicGetRoutes.has(routeKey)) ||
    (method === 'POST' && publicPostRoutes.has(routeKey));
  const platformSession = isPublic || (path[0] !== 'platform' && !isBroadcastAuth)
    ? null
    : await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  const impersonationSession = isPublic || path[0] === 'platform'
    ? null
    : await getToken({
        req: request,
        secret: process.env.NEXTAUTH_SECRET,
        cookieName: IMPERSONATION_COOKIE,
      });
  const regularSession = isPublic
    ? null
    : await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  const sessionToken = isPublic
    ? null
    : path[0] === 'platform' || (isBroadcastAuth && platformSession?.role === 'platform_admin')
      ? platformSession
      : impersonationSession?.impersonationId
        ? impersonationSession
        : regularSession;
  const apiToken =
    sessionToken && typeof sessionToken.apiToken === 'string'
      ? sessionToken.apiToken
      : null;
  const isPlatformRoute = path[0] === 'platform' || (
    isBroadcastAuth && sessionToken?.role === 'platform_admin'
  );
  const isTenantRegistration = routeKey === 'tenant/register' && method === 'POST';
  const isTenantSignupVerification = [
    'tenant/register/send-otp',
    'tenant/register/resend-otp',
    'tenant/register/verify-otp',
  ].includes(routeKey) && method === 'POST';
  const isMemberSignup = [
    'member/register/send-otp',
    'member/register/resend-otp',
    'member/register/verify-otp',
    'member/register',
  ].includes(routeKey) && method === 'POST';
  const isPublicTenantDirectory = routeKey === 'public/tenants' && method === 'GET';
  const isPublicLoginTenantOptions =
    (routeKey === 'login/tenant-options' || routeKey === 'auth/tenant-options') && method === 'POST';
  // the realtime settings and the push public key are the same for everybody: the backend answers them without a tenant
  const isTenantlessPublicSetting = method === 'GET' && (
    routeKey === 'broadcasting/config' || routeKey === 'push/vapid-public-key'
  );
  if (!isPublic && !isPlatformRoute && sessionToken?.role === 'platform_admin') {
    return NextResponse.json({ message: 'মসজিদ অ্যাকাউন্ট প্রয়োজন।' }, { status: 403 });
  }
  const requestedTenantSlug = request.headers.get('x-tenant-slug');
  const sessionTenantSlug = typeof sessionToken?.tenantSlug === 'string'
    ? sessionToken.tenantSlug
    : null;
  let tenantSlug = isPlatformRoute
    ? null
    : sessionTenantSlug || requestedTenantSlug;
  if (
    !isPublic &&
    !isPlatformRoute &&
    sessionTenantSlug &&
    requestedTenantSlug &&
    requestedTenantSlug !== sessionTenantSlug
  ) {
    return NextResponse.json({ message: 'এই সেশনটি নির্ধারিত মসজিদের জন্য সীমাবদ্ধ।' }, { status: 403 });
  }
  if (
    !isPublic &&
    !isPlatformRoute &&
    typeof sessionToken?.impersonationId === 'number' &&
    request.headers.get('x-tenant-slug') &&
    request.headers.get('x-tenant-slug') !== tenantSlug
  ) {
    return NextResponse.json({ message: 'এই সেশনটি নির্ধারিত মসজিদের জন্য সীমাবদ্ধ।' }, { status: 403 });
  }
  if (!tenantSlug && !isPlatformRoute && !isTenantRegistration) {
    const queryTenant = request.nextUrl.searchParams.get('tenant');
    const referer = request.headers.get('referer');
    const refererMatch = referer
      ? new URL(referer).pathname.match(/^\/t\/([^/]+)/)
      : null;
    tenantSlug = queryTenant || (refererMatch ? decodeURIComponent(refererMatch[1]) : null);
  }

  if (!isPublic && !apiToken) {
    return NextResponse.json(
      { message: 'সাইন ইন করা হয়নি।' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (!isPlatformRoute && !isTenantRegistration && !isTenantSignupVerification && !isMemberSignup && !isPublicTenantDirectory && !isPublicLoginTenantOptions && !isTenantlessPublicSetting && !tenantSlug) {
    return NextResponse.json(
      { message: 'মসজিদের ঠিকানা প্রয়োজন।' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const targetUrl = new URL(path.map(encodeURIComponent).join('/'), API_BACKEND_URL);
  targetUrl.search = request.nextUrl.search;

  const headers = new Headers({ Accept: 'application/json' });
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);
  if (apiToken) headers.set('Authorization', `Bearer ${apiToken}`);
  if (tenantSlug) headers.set('X-Tenant-Slug', tenantSlug);

  if (
    routeKey === 'logout' &&
    method === 'POST' &&
    typeof impersonationSession?.apiToken === 'string' &&
    typeof impersonationSession.impersonationId === 'number'
  ) {
    try {
      const canUsePlatformSession = regularSession?.role === 'platform_admin'
        && typeof regularSession.apiToken === 'string';
      let endResponse = await fetch(
        new URL(
          canUsePlatformSession
            ? `platform/impersonations/${impersonationSession.impersonationId}/end`
            : `impersonations/${impersonationSession.impersonationId}/end`,
          API_BACKEND_URL
        ),
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${canUsePlatformSession ? regularSession.apiToken : impersonationSession.apiToken}`,
            ...(canUsePlatformSession ? {} : { 'X-Tenant-Slug': String(impersonationSession.tenantSlug || '') }),
          },
          cache: 'no-store',
        }
      );
      if (!endResponse.ok && canUsePlatformSession) {
        endResponse = await fetch(
          new URL(`impersonations/${impersonationSession.impersonationId}/end`, API_BACKEND_URL),
          {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${impersonationSession.apiToken}`,
              'X-Tenant-Slug': String(impersonationSession.tenantSlug || ''),
            },
            cache: 'no-store',
          }
        );
      }
      if (!endResponse.ok) {
        return NextResponse.json({ message: 'অন্য অ্যাকাউন্টের সেশন শেষ করা যায়নি।' }, { status: endResponse.status });
      }
      const response = NextResponse.json(1, { headers: { 'Cache-Control': 'no-store, private' } });
      response.cookies.delete(IMPERSONATION_COOKIE);
      return response;
    } catch (error) {
      console.error(
        'API backend impersonation logout failed:',
        error instanceof Error ? error.message : 'Unknown error'
      );
      return NextResponse.json({ message: 'এপিআই সেবা সাময়িকভাবে পাওয়া যাচ্ছে না।' }, { status: 502 });
    }
  }

  try {
    const response = await fetch(targetUrl, {
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
    });
    const responseHeaders = new Headers({
      'Cache-Control': 'no-store, private',
    });
    for (const header of ['content-type', 'retry-after', 'x-ratelimit-limit', 'x-ratelimit-remaining']) {
      const value = response.headers.get(header);
      if (value) responseHeaders.set(header, value);
    }

    return new NextResponse(
      response.status === 204 ? null : await response.arrayBuffer(),
      { status: response.status, headers: responseHeaders }
    );
  } catch (error) {
    console.error(
      'API backend proxy request failed:',
      error instanceof Error ? error.message : 'Unknown error'
    );

    return NextResponse.json(
      { message: 'এপিআই সেবা সাময়িকভাবে পাওয়া যাচ্ছে না।' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
