import app from '../app.json';

const REPO = 'FilippoL/LoveNotes';
export const VERSION: string = app.expo.version;
export const PRIVACY_URL = `https://github.com/${REPO}/blob/main/PRIVACY.md`;

export function isNewer(tag: string, current: string): boolean {
  const parts = (v: string) => v.replace(/^v/, '').split('.').map(Number);
  const [a, b] = [parts(tag), parts(current)];
  for (let i = 0; i < 3; i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

/** Download page of a newer release, or null. Sideloaded apps get no automatic updates. */
export async function findUpdate(): Promise<string | null> {
  try {
    const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`);
    if (!response.ok) return null;
    const release = await response.json();
    return isNewer(release.tag_name, VERSION) ? release.html_url : null;
  } catch {
    return null; // offline
  }
}
