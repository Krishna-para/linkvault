/**
 * Firebase phone sign-in, loaded only when someone uses it (the library is big).
 * Firebase shows an invisible reCAPTCHA, texts the code, and checks it.
 * We then send Firebase's ID token to our server, which checks its signature.
 */
let auth = null;

async function getAuthFor(config) {
  if (auth) return auth;
  const [{ initializeApp }, { getAuth }] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  auth = getAuth(initializeApp(config));
  auth.useDeviceLanguage();
  return auth;
}

/** Sends the SMS. Returns a function that takes the code and gives back a Firebase ID token. */
export async function sendFirebaseCode(config, phone, buttonId) {
  const a = await getAuthFor(config);
  const { RecaptchaVerifier, signInWithPhoneNumber } = await import('firebase/auth');
  window.lvRecaptcha?.clear?.();
  window.lvRecaptcha = new RecaptchaVerifier(a, buttonId, { size: 'invisible' });
  const confirmation = await signInWithPhoneNumber(a, phone, window.lvRecaptcha);
  return async (code) => {
    const result = await confirmation.confirm(code);
    return result.user.getIdToken();
  };
}

/** Firebase error codes → plain words. */
export function firebaseMessage(err) {
  const map = {
    'auth/invalid-phone-number': 'Enter a valid mobile number.',
    'auth/too-many-requests': 'Too many tries from this device. Wait a while and try again.',
    'auth/invalid-verification-code': "That code isn't right.",
    'auth/code-expired': 'This code has expired. Ask for a new one.',
    'auth/quota-exceeded': 'SMS limit reached for today. Try email instead.',
    'auth/billing-not-enabled': 'Texting real numbers is not turned on for this app yet. Please sign up with email for now.',
    'auth/invalid-app-credential': 'The security check failed for this website address. Reload the page and try again.',
    'auth/missing-client-identifier': 'The security check could not start. Reload the page and try again.',
    'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'auth/operation-not-allowed': 'Phone sign-in is not turned on in Firebase (Authentication → Sign-in method).',
    'auth/captcha-check-failed': 'The security check failed. Reload the page and try again.',
    'auth/unauthorized-domain': 'This website address is not allowed in Firebase (Authentication → Settings → Authorized domains).',
  };
  if (map[err?.code]) return map[err.code];
  console.warn('[firebase]', err?.code, err?.message); // visible in the browser console (F12) for debugging
  return `Phone sign-in failed (${err?.code || 'unknown error'}). Try again, or use email.`;
}
