/**
 * "Continue with Google" through Firebase, loaded only when someone taps it (the library is big).
 * Google signs the person in; we send Firebase's ID token to our server, which checks its signature
 * and logs them into LinkVault. We then sign out of Firebase: LinkVault keeps its own session.
 */
let auth = null;

async function getAuthFor(config) {
  if (auth) return auth;
  const [{ initializeApp }, { getAuth }] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  auth = getAuth(initializeApp(config));
  auth.useDeviceLanguage();
  return auth;
}

const REDIRECT_FLAG = 'lv_google_redirect';

/** Opens Google's account picker. Returns an ID token, or null if the page is moving to Google instead. */
export async function googleIdToken(config) {
  const a = await getAuthFor(config);
  const { GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut } = await import('firebase/auth');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(a, provider);
    const token = await result.user.getIdToken();
    signOut(a).catch(() => {});
    return token;
  } catch (err) {
    // some phones/browsers don't allow popups: go to Google and come back instead
    if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/operation-not-supported-in-this-environment') {
      sessionStorage.setItem(REDIRECT_FLAG, '1');
      await signInWithRedirect(a, provider);
      return null;
    }
    throw err;
  }
}

/** After coming back from Google's page (the no-popup way): the ID token, if there is one. */
export async function googleRedirectToken(config) {
  if (!sessionStorage.getItem(REDIRECT_FLAG)) return null;
  sessionStorage.removeItem(REDIRECT_FLAG);
  const a = await getAuthFor(config);
  const { getRedirectResult, signOut } = await import('firebase/auth');
  const result = await getRedirectResult(a);
  if (!result) return null;
  const token = await result.user.getIdToken();
  signOut(a).catch(() => {});
  return token;
}

/** The person closed Google's window: not an error worth showing. */
export const googleCancelled = (err) => ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(err?.code);

/** Firebase error codes → plain words. */
export function firebaseMessage(err) {
  const map = {
    'auth/too-many-requests': 'Too many tries from this device. Wait a while and try again.',
    'auth/operation-not-allowed': 'Google sign-in is not turned on in Firebase yet (Authentication → Sign-in method → Google).',
    'auth/unauthorized-domain': 'This website address is not allowed in Firebase (Authentication → Settings → Authorized domains).',
    'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'auth/account-exists-with-different-credential': 'This email already signs in another way. Use the email code instead.',
    'auth/internal-error': 'Google sign-in hit a problem. Try again, or use your email.',
  };
  if (map[err?.code]) return map[err.code];
  console.warn('[firebase]', err?.code, err?.message); // visible in the browser console (F12) for debugging
  return `Google sign-in failed (${err?.code || 'unknown error'}). Try again, or use your email.`;
}
