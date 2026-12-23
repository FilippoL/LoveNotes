import { errorMessage } from '../services/errors';

test('explains Firebase codes in plain words', () => {
  const error = { name: 'FirebaseError', code: 'auth/email-already-in-use', message: 'Firebase: Error (auth/email-already-in-use).' };
  expect(errorMessage(error)).toBe('There is already an account with this email. Log in, or reset your password.');
});

test('keeps our own messages and never shows raw Firebase text', () => {
  expect(errorMessage(new Error('Wrong passphrase'))).toBe('Wrong passphrase');
  const unknown = { name: 'FirebaseError', code: 'auth/internal-error', message: 'Firebase: Error (auth/internal-error).' };
  expect(errorMessage(unknown)).toBe('Please try again. (auth/internal-error)');
});
