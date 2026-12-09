export type AccessTokenClaims = {
  sub: string;
  isPlatformAdmin: boolean;
  mosqueId?: string;
  mosqueSlug?: string;
  membershipId?: string;
  roleKey?: string;
};

export type AuthenticatedMembership = {
  id: string;
  userId: string;
  mosqueId: string;
  roleId: string;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
  mosque: {
    id: string;
    slug: string;
    name: string;
    isSuspended: boolean;
  };
  role: {
    key: string;
    name: string;
    permissions: string[];
  };
};
