export interface TenantInfo {
  tenantId: string;
  name: string;
  slug: string;
  role: string;
  isOwner: boolean;
}

export interface AuthUser {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  locale: string;
  isSystemAdmin: boolean;
  currentTenant: TenantInfo | null;
  emailConfirmed: boolean;
  mfaEnabled: boolean;
  /** Admin whose session has not passed 2FA yet: admin pages stay locked until it does. */
  adminMfaRequired: boolean;
  /** Set while an admin is "editing as" this customer. */
  impersonation: { tenantId: string; tenantName: string; reason: string | null; expiresAt: string } | null;
}
