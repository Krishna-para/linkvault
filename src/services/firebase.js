const { createRemoteJWKSet, jwtVerify } = require('jose');
const config = require('../config');
const { HttpError } = require('../utils/errors');

/**
 * Firebase phone sign-in: Firebase texts the code and checks it in the browser, then gives the app
 * an ID token. We check that token's signature against Google's public keys, so no service-account
 * secret is needed: only FIREBASE_PROJECT_ID.
 */
const GOOGLE_KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwks = null;

async function verifyFirebaseToken(idToken) {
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
    throw new HttpError(401, 'Phone sign-in could not be checked. Try again.');
  }
  if (!payload.sub || !payload.phone_number) throw new HttpError(401, 'This Firebase sign-in has no phone number.');
  return payload.phone_number; // already E.164, e.g. +919876543210
}

/** Tests use their own signing keys instead of Google's. */
const useKeysForTesting = (keySet) => { jwks = keySet; };

module.exports = { verifyFirebaseToken, useKeysForTesting };
