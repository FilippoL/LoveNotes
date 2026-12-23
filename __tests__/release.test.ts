import { isNewer } from '../services/release';

test('compares release tags numerically', () => {
  expect(isNewer('v1.10.0', '1.9.0')).toBe(true);
  expect(isNewer('v1.0.0', '1.0.0')).toBe(false);
  expect(isNewer('v0.9.9', '1.0.0')).toBe(false);
});
