/**
 * Admin access requires a session that has passed TOTP MFA (Authenticator Assurance Level 2).
 * A signed-in admin who has only entered a password (aal1) must be treated like any other user:
 * see docs/SECURITY-AUDIT.md S-01 / S-02 and BUILD-PLAN T2.8. The database enforces the same rule
 * in private.is_admin() (migration 032).
 */

interface MfaCapableClient {
  auth: {
    mfa: {
      getAuthenticatorAssuranceLevel(): Promise<{ data: { currentLevel: string | null } | null }>
    }
  }
}

/** True when the session behind `supabase` (a user-scoped client) is at aal2. Never throws. */
export async function sessionIsAal2(supabase: MfaCapableClient): Promise<boolean> {
  try {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    return data?.currentLevel === 'aal2'
  } catch {
    return false
  }
}

/** Admin role AND an MFA-verified session. */
export async function isMfaAdmin(supabase: MfaCapableClient, role: string | null | undefined): Promise<boolean> {
  return role === 'admin' && (await sessionIsAal2(supabase))
}
