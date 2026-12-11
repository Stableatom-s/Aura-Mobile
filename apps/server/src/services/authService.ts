import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';

const googleClient = new OAuth2Client();
let cachedAppleJwks: ReturnType<Awaited<typeof import('jose')>['createRemoteJWKSet']> | null = null;

export interface VerifiedOAuthUser {
  oauthId: string;
  email: string;
  fullName?: string;
  avatarUrl?: string;
}

// 1. Verify Google ID Token
export async function verifyGoogleToken(idToken: string): Promise<VerifiedOAuthUser> {
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: [
      process.env.GOOGLE_CLIENT_ID_WEB || '',
      process.env.GOOGLE_CLIENT_ID_IOS || '',
      process.env.GOOGLE_CLIENT_ID_ANDROID || '',
    ].filter(Boolean),
  });

  const payload = ticket.getPayload();
  if (!payload || !payload.email) {
    throw new Error('Invalid Google token payload');
  }

  return {
    oauthId: payload.sub,
    email: payload.email,
    fullName: payload.name || payload.given_name || 'Aura Member',
    avatarUrl: payload.picture,
  };
}

// 2. Verify Apple Identity Token (dynamic ESM import for Vercel Node.js compatibility)
export async function verifyAppleToken(
  identityToken: string,
  userMetadata?: { name?: { firstName?: string; lastName?: string } }
): Promise<VerifiedOAuthUser> {
  const { createRemoteJWKSet, jwtVerify } = await import('jose');

  if (!cachedAppleJwks) {
    cachedAppleJwks = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));
  }

  const { payload } = await jwtVerify(identityToken, cachedAppleJwks, {
    issuer: 'https://appleid.apple.com',
    ...(process.env.APPLE_BUNDLE_ID ? { audience: process.env.APPLE_BUNDLE_ID } : {}),
  });

  if (!payload.sub) {
    throw new Error('Malformed Apple identity token');
  }

  const fullName = userMetadata?.name
    ? [userMetadata.name.firstName, userMetadata.name.lastName].filter(Boolean).join(' ')
    : undefined;

  return {
    oauthId: payload.sub,
    email:
      typeof payload.email === 'string'
        ? payload.email
        : `${payload.sub}@privaterelay.appleid.com`,
    fullName: fullName || 'Aura Member',
  };
}

// 3. Issue Aura App Session Token
export function signSessionJwt(userId: string): string {
  return jwt.sign({ userId }, process.env.JWT_SECRET || 'fallback_secret', {
    expiresIn: '30d',
  });
}