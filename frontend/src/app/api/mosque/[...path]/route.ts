import { getToken } from 'next-auth/jwt';
import { NextRequest, NextResponse } from 'next/server';
import { API_BACKEND_URL } from '../../../../lib/server-api-base-url';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const methods = new Set(['GET', 'POST', 'PATCH', 'PUT', 'DELETE']);

function isPublicRoute(method: string, path: string[]) {
  if (method === 'GET' && path[0] === 'public' && path[1] === 'mosques') return true;
  if (
    method === 'POST'
    && path.length === 4
    && path[0] === 'public'
    && path[1] === 'mosques'
    && path[2] === 'registration'
    && ['send-code', 'verify-code', 'complete'].includes(path[3])
  ) return true;
  if (method === 'GET' && path.length === 3 && path[0] === 'public' && path[1] === 'payments') return true;
  if (method === 'POST' && path.length === 2 && path[0] === 'public' && path[1] === 'assistant') return true;
  if (
    method === 'POST'
    && path.length === 5
    && path[0] === 'public'
    && path[1] === 'mosques'
    && path[3] === 'donations'
    && path[4] === 'checkout'
  ) return true;
  if (
    method === 'POST'
    && path.length === 2
    && path[0] === 'auth'
    && path[1] === 'login'
  ) return true;
  return false;
}

async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const method = request.method.toUpperCase();
  if (!path.length || !path.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) {
    return NextResponse.json({ message: 'Not found.' }, { status: 404 });
  }
  if (!methods.has(method)) {
    return NextResponse.json({ message: 'Method not allowed.' }, { status: 405 });
  }

  const publicRoute = isPublicRoute(method, path);
  const session = publicRoute
    ? null
    : await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  if (!publicRoute && (!session || typeof session.apiToken !== 'string')) {
    return NextResponse.json({ message: 'Unauthenticated.' }, { status: 401 });
  }

  if (!publicRoute) {
    const isPlatform = path[0] === 'platform';
    if (isPlatform && session?.role !== 'platform_admin') {
      return NextResponse.json({ message: 'Platform administrator access is required.' }, { status: 403 });
    }
    if (!isPlatform) {
      const tenantSlug = typeof session?.tenantSlug === 'string' ? session.tenantSlug : '';
      if (path[0] !== 'mosques' || path[1] !== tenantSlug) {
        return NextResponse.json({ message: 'This session is limited to another mosque.' }, { status: 403 });
      }
    }
  }

  const target = new URL(path.map(encodeURIComponent).join('/'), API_BACKEND_URL);
  target.search = request.nextUrl.search;
  const headers = new Headers({ Accept: 'application/json' });
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);
  if (session?.apiToken) headers.set('Authorization', `Bearer ${session.apiToken}`);

  try {
    const response = await fetch(target, {
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
      signal: AbortSignal.timeout(
        path.length === 2 && path[0] === 'platform' && path[1] === 'backups' && method === 'POST'
          ? 300_000
          : 25_000,
      ),
    });
    const responseHeaders = new Headers({ 'Cache-Control': 'no-store, private' });
    const isBackupDownload = method === 'GET'
      && path[0] === 'platform'
      && path[1] === 'backups'
      && path.length === 4
      && path[3] === 'download';
    for (const header of ['content-type', 'content-disposition', 'content-length']) {
      const value = response.headers.get(header);
      if (value) responseHeaders.set(header, value);
    }
    if (response.status === 204) return new NextResponse(null, { status: 204, headers: responseHeaders });
    return new NextResponse(isBackupDownload ? response.body : await response.arrayBuffer(), {
      status: response.status,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error(
      'Mosque API proxy request failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    return NextResponse.json(
      { message: 'The mosque API service is unavailable.' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
