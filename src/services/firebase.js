const { createRemoteJWKSet, jwtVerify } = require('jose');
const config = require('../config');
const { HttpError } = require('../utils/errors');

/**
 * Firebase sign-in (Google, and phone if it's ever turned on): Firebase does the sign-in in the browser
 * and gives the app an ID token. We check that token's signature against Google's public keys, so no
 * service-account secret is needed: only FIREBASE_PROJECT_ID.
 */
const GOOGLE_KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwks = null;

/** Check a Firebase ID token and return what's inside it (email, name, phone_number, sign-in provider…). */
async function verifyIdToken(idToken) {
  const projectId = config.firebase.projectId;
  if (!projectId) throw new HttpError(500, 'FIREBASE_PROJECT_ID is not set on the server.');
  jwks ??= createRemoteJWKSet(new URL(GOOGLE_KEYS));
  let payload;
  try {
    ({ payload } = await jwtVerify(idToken, jwks, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ['RS256'],
    }));
  } catch {
    throw new HttpError(401, 'Sign-in could not be checked. Try again.');
  }
  if (!payload.sub) throw new HttpError(401, 'Sign-in could not be checked. Try again.');
  return payload;
}

/** Phone sign-in: the verified number, already in +91… form. */
async function verifyFirebaseToken(idToken) {
  const payload = await verifyIdToken(idToken);
  if (!payload.phone_number) throw new HttpError(401, 'This Firebase sign-in has no phone number.');
  return payload.phone_number;
}

/** Google sign-in: the Google account's confirmed email and name. */
async function verifyGoogleToken(idToken) {
  const payload = await verifyIdToken(idToken);
  if (payload.firebase?.sign_in_provider !== 'google.com') throw new HttpError(401, 'This is not a Google sign-in.');
  if (!payload.email || payload.email_verified !== true) throw new HttpError(401, 'This Google account has no confirmed email.');
  return { email: String(payload.email).toLowerCase(), name: payload.name || null };
}

/** Tests use their own signing keys instead of Google's. */
const useKeysForTesting = (keySet) => { jwks = keySet; };

module.exports = { verifyFirebaseToken, verifyGoogleToken, useKeysForTesting };
