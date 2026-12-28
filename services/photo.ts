import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { MAX_BYTES } from './cards';

const SIZES = [1600, 1280, 1024, 800, 640, 480];

/** Camera or gallery photo as a base64 JPEG small enough for one note, or null if cancelled. */
export async function choosePhoto(camera: boolean): Promise<string | null> {
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    throw new Error('Allow camera access to take a photo');
  }
  const open = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const result = await open({ mediaTypes: ['images'] });
  if (result.canceled) return null;
  const { uri, width, height } = result.assets[0];
  try {
    return await shrink(uri, width, height);
  } finally {
    // The picker's unsealed copy. Never touch anything outside our own cache.
    if (uri.startsWith(FileSystem.cacheDirectory!)) await FileSystem.deleteAsync(uri, { idempotent: true });
  }
}

async function shrink(uri: string, width: number, height: number): Promise<string> {
  // Re-encoding also drops the location and other metadata.
  for (const size of SIZES) {
    const context = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > size) context.resize(width >= height ? { width: size } : { height: size });
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
    await FileSystem.deleteAsync(saved.uri, { idempotent: true });
    if (saved.base64!.length * 0.75 <= MAX_BYTES) return saved.base64!;
  }
  throw new Error('This photo is too large');
}
