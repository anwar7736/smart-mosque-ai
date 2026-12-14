import type { NextAuthOptions, User } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { API_BACKEND_URL } from './server-api-base-url';

type LoginRole = 'user' | 'admin' | 'platform_admin';
type LoginUser = User & {
  role: LoginRole;
  tenantSlug?: string;
  membershipRole?: string;
  permissions?: string[];
  email?: string | null;
  phone?: string;
  token_no?: string;
  photo?: string;
  address?: string;
  apiToken: string;
};

async function authorizeLogin(credentials: Record<string, string>): Promise<LoginUser | null> {
  const requestedPlatformRole = credentials.role === 'platform_admin';
  const username = credentials.username?.trim();
  const password = credentials.password;
  const tenantSlug = credentials.tenantSlug?.trim().toLowerCase();

  if (!username || !password) return null;
  if (!requestedPlatformRole && !tenantSlug) return null;

  try {
    const response = await fetch(`${API_BACKEND_URL}auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: username,
        password,
        ...(credentials.otp ? { otp: credentials.otp } : {}),
        ...(tenantSlug ? { mosqueSlug: tenantSlug } : {}),
      }),
      cache: 'no-store',
    });

    if (!response.ok) {
      return null;
    }

    const data: unknown = await response.json();
    if (!data || typeof data !== 'object') return null;
    const result = data as Record<string, unknown>;
    const account = result.user;
    if (
      typeof result.accessToken !== 'string'
      || !account
      || typeof account !== 'object'
    ) return null;
    const record = account as Record<string, unknown>;
    if (typeof record.id !== 'string' || typeof record.name !== 'string') return null;

    if (requestedPlatformRole) {
      if (record.isPlatformAdmin !== true) return null;
      return {
        id: record.id,
        name: record.name,
        email: typeof record.email === 'string' ? record.email : null,
        role: 'platform_admin',
        permissions: [],
        apiToken: result.accessToken,
      };
    }

    const membership = record.membership;
    if (!membership || typeof membership !== 'object') return null;
    const member = membership as Record<string, unknown>;
    if (typeof member.mosqueSlug !== 'string' || typeof member.role !== 'string') return null;
    const role: LoginRole = member.role === 'MOSQUE_ADMIN' ? 'admin' : 'user';
    return {
      id: record.id,
      name: record.name,
      email: typeof record.email === 'string' ? record.email : null,
      role,
      tenantSlug: member.mosqueSlug,
      membershipRole: member.role,
      permissions: Array.isArray(member.permissions)
        ? member.permissions.filter((permission): permission is string => typeof permission === 'string')
        : [],
      apiToken: result.accessToken,
    };
  } catch (error) {
    console.error('Authentication service request failed:', error);
    throw new Error('Authentication service is unavailable.');
  }
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },
  pages: { signIn: '/login' },
  providers: [
    CredentialsProvider({
      name: 'Mosque account',
      credentials: {
        role: { label: 'Account type', type: 'text' },
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
        otp: { label: 'Authenticator code', type: 'text' },
      },
      authorize: authorizeLogin,
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const account = user as LoginUser;
        token.sub = account.id;
        token.role = account.role;
        token.name = account.name;
        token.email = account.email;
        token.phone = account.phone;
        token.token_no = account.token_no;
        token.photo = account.photo;
        token.address = account.address;
        token.apiToken = account.apiToken;
        token.tenantSlug = account.tenantSlug;
        token.membershipRole = account.membershipRole;
        token.permissions = account.permissions;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub || '';
        session.user.role = token.role === 'platform_admin'
          ? 'platform_admin'
          : token.role === 'admin'
            ? 'admin'
            : 'user';
        session.user.tenantSlug = token.tenantSlug;
        session.user.name = token.name;
        session.user.email = token.email;
        session.user.phone = token.phone;
        session.user.token_no = token.token_no;
        session.user.photo = token.photo;
        session.user.address = token.address;
        session.user.membershipRole = token.membershipRole;
        session.user.permissions = token.permissions ?? [];
      }
      return session;
    },
  },
};
