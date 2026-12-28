import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { collection, doc, getDoc, getDocsFromServer, limit, orderBy, query, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { isNewNote } from './timing';

const TASK = 'lovenotes-new-note';
const DRAW = 'draw-ready';
const CHANNEL = 'notes';
const seenKey = (pairId: string) => `seen_${pairId}`;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
  }),
});

async function channel() {
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Notes', importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export async function scheduleDrawReady(ms: number) {
  await Notifications.cancelScheduledNotificationAsync(DRAW);
  if (ms < 1000) return;
  await channel();
  await Notifications.scheduleNotificationAsync({
    identifier: DRAW,
    content: { title: 'LoveNotes', body: 'You can draw a note again.' },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.ceil(ms / 1000),
      channelId: CHANNEL,
    },
  });
}

/** Records the newest note already shown in the app, so it is not announced again. */
export const markSeen = (pairId: string, newestMs: number) => AsyncStorage.setItem(seenKey(pairId), String(newestMs));

/** Reads only who wrote when. The content stays sealed. */
async function checkForNote() {
  await auth.authStateReady();
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const pairId = (await getDoc(doc(db, 'users', uid))).data()?.pairId;
  if (!pairId) return;
  const members: string[] = (await getDoc(doc(db, 'pairs', pairId))).data()?.members ?? [];
  const partner = members.find((member) => member !== uid);
  if (!partner) return;
  // Only the newest one: reading the whole deck every time would eat the free quota.
  const cards = await getDocsFromServer(
    query(
      collection(db, 'cards'),
      where('pairId', '==', pairId),
      where('creatorId', '==', partner),
      orderBy('createdAt', 'desc'),
      limit(1),
    ),
  );
  const newest = Math.max(0, ...cards.docs.map((card) => card.data().createdAt?.toMillis() ?? 0));
  const seen = await AsyncStorage.getItem(seenKey(pairId));
  if (isNewNote(newest, seen === null ? null : Number(seen))) {
    await channel();
    await Notifications.scheduleNotificationAsync({
      content: { title: 'LoveNotes', body: 'A note is waiting.' },
      trigger: { channelId: CHANNEL },
    });
  }
  await markSeen(pairId, newest);
}

// Has to be defined when the bundle loads: Android starts it without any screen.
TaskManager.defineTask(TASK, async () => {
  try {
    await checkForNote();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function startAlerts() {
  await channel();
  if (!(await Notifications.requestPermissionsAsync()).granted) return;
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
}

export async function stopAlerts() {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
}
