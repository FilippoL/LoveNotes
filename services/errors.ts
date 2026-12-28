const MESSAGES: Record<string, string> = {
  'auth/email-already-in-use': 'There is already an account with this email. Log in, or reset your password.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/invalid-email': 'That email address is not valid.',
  'auth/missing-email': 'Enter your email.',
  'auth/missing-password': 'Enter your password.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/requires-recent-login': 'Log out, log in again, then retry.',
  unavailable: 'No connection. Check your internet and try again.',
  'permission-denied': 'You are not allowed to do that right now.',
};

/** What to tell the person: Firebase errors are translated, ours are already readable. */
export function errorMessage(error: any): string {
  if (error?.name === 'FirebaseError') {
    return MESSAGES[error.code] ?? `Please try again. (${error.code})`;
  }
  return error?.message ?? String(error);
}
