// Everything that differs between the website and the Android app lives here.
import { Capacitor, SystemBars, SystemBarsStyle, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isReminderId, type Planned, type RemindKind } from './reminders';

export const isNative = () => Capacitor.isNativePlatform();

/** What the browser says about itself; `standalone` is known only to Safari: true when the page was opened from the Home Screen. */
const nav = () => (typeof navigator === 'undefined' ? null : (navigator as Navigator & { standalone?: boolean }));
/** The website on an iPhone or iPad, where every browser is Safari inside. A Mac may know `standalone` too, but has nothing to touch. */
export const onIos = () => !isNative() && typeof nav()?.standalone === 'boolean' && nav()!.maxTouchPoints > 0;
/** The same in a tab of the browser. What is logged there does not go along to the app on the Home Screen: the two keep their data apart. */
export const iosTab = () => onIos() && !nav()!.standalone;
/** Safari on an iPhone shows a pressed button (`:active`) only on a page that listens for touches: without this nothing moved under the finger. */
export function showPresses() {
  if (onIos()) document.addEventListener('touchstart', () => {}, { passive: true });
}
/** Safari cannot make the phone vibrate. */
export const canVibrate = () => isNative() || typeof nav()?.vibrate === 'function';

// ---------- haptics ----------
/** tap and press: small changes; success and warning: an outcome; alert: a long buzz felt in a pocket (rest over). */
export type HapticKind = 'tap' | 'press' | 'success' | 'warning' | 'alert';
let hapticsOn = true;
export const setHaptics = (on: boolean) => {
  hapticsOn = on;
};

/** A short vibration for feedback. Silently does nothing where vibration isn't available or it's turned off. */
export function haptic(kind: HapticKind) {
  if (!hapticsOn) return;
  try {
    if (isNative()) {
      const p =
        kind === 'alert'
          ? Haptics.vibrate({ duration: 500 })
          : kind === 'success'
          ? Haptics.notification({ type: NotificationType.Success })
          : kind === 'warning'
            ? Haptics.notification({ type: NotificationType.Warning })
            : Haptics.impact({ style: kind === 'press' ? ImpactStyle.Medium : ImpactStyle.Light });
      p.catch(() => {});
      return;
    }
    nav()?.vibrate?.(kind === 'alert' ? [200, 100, 200] : kind === 'success' ? [12, 60, 18] : kind === 'warning' ? [30, 40, 30] : kind === 'press' ? 16 : 8);
  } catch {
    /* never let feedback break an action */
  }
}

// ---------- Android back button ----------
export type BackResult = 'closed-sheet' | 'step' | 'meals' | 'before' | 'inside' | 'today' | 'exit';
/**
 * What the back button should do: close the sheet, else go back a step in the welcome, to the screen Settings was opened
 * from (`from`) or to Today, else leave the app.
 */
export function backAction(s: { sheetOpen: boolean; tab: string; step?: boolean; from?: string; inside?: boolean }): BackResult {
  if (s.sheetOpen) return 'closed-sheet';
  if (s.tab === 'welcome' && s.step) return 'step';
  // A list of dishes is opened from Meals, so back goes there.
  if (s.tab === 'dishes') return 'meals';
  if ((s.tab === 'meals' || s.tab === 'settings' || s.tab === 'train') && s.inside) return 'inside';
  if (s.tab === 'settings' && s.from) return 'before';
  if (s.tab !== 'today' && s.tab !== 'welcome') return 'today';
  return 'exit';
}

interface NativeHooks {
  /**
   * `step`: whether the welcome has a step before the one that is showing. `from`: the screen Settings was opened from. `inside`: Meals shows
   * something that was opened in it, a search, Settings one of its parts, and Train a workout, another day or another part.
   */
  state: () => { sheetOpen: boolean; tab: string; step?: boolean; from?: string; inside?: boolean };
  closeSheet: () => void;
  goStepBack: () => void;
  goToday: () => void;
  goMeals: () => void;
  goBefore: () => void;
  goInside: () => void;
  onPause: () => void;
  onResume?: () => void;
  /** A reminder notification was tapped. */
  onReminder?: (kind: RemindKind) => void;
}

/** Takes the splash screen away. It never hides by itself, so start-up must always get here. */
export const hideSplash = async () => {
  if (isNative()) await SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => {});
};

const Frame = registerPlugin<{ paint(o: { colour: string }): Promise<void> }>('Frame');
/**
 * The phone's own bars round the screen: the clock and the signs beside it are white over a dark room of the welcome and dark over a light one, and where
 * the page does not run under them the strips behind them take the room's `colour`. Without one both are as on every other screen, light or dark with
 * the phone. They start white on the orange of the splash screen (capacitor.config.ts, styles.xml).
 */
export function barSigns(colour = '', light = false) {
  if (!isNative()) return;
  void SystemBars.setStyle({ style: !colour ? SystemBarsStyle.Default : light ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {});
  void Frame.paint({ colour }).catch(() => {});
}

/** Wires up the Android app: back button, and saving when the app goes to the background. */
export async function initNative(h: NativeHooks) {
  if (!isNative()) return;
  // One entry for every answer, so the type check refuses a new one that nobody acts on: it used to close the app.
  const does: Record<BackResult, () => void> = {
    'closed-sheet': h.closeSheet,
    step: h.goStepBack,
    meals: h.goMeals,
    before: h.goBefore,
    inside: h.goInside,
    today: h.goToday,
    exit: () => void App.exitApp(),
  };
  await App.addListener('backButton', () => does[backAction(h.state())]());
  await App.addListener('pause', () => h.onPause());
  if (h.onResume) {
    const r = h.onResume;
    await App.addListener('resume', () => r());
  }
  if (h.onReminder) {
    const go = h.onReminder;
    await LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      const k = a.notification.extra?.kind as RemindKind | undefined;
      if (k) go(k);
    }).catch(() => {});
  }
}

// ---------- reminders ----------
/** Asks for permission to show notifications if it hasn't been granted. False on the website or when refused. */
export async function notificationsAllowed(ask: boolean): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const p = await LocalNotifications.checkPermissions();
    if (p.display === 'granted') return true;
    if (!ask || p.display === 'denied') return false;
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch {
    return false;
  }
}

/**
 * What every notification of ours has in common. Never exact: the plugin asks for exact alarms unless told not to, and
 * this app does not have that permission (AndroidManifest.xml), so on Android 12 and later it would open the phone's
 * "Alarms & reminders" page and schedule nothing. The phone may show these a little late.
 */
const PLAIN = { isExactNotification: false, smallIcon: 'ic_stat_cut90', iconColor: '#29281E' };

/** Replaces our pending reminders with this plan. Other notifications are left alone. */
export async function scheduleReminders(plan: Planned[]) {
  if (!isNative()) return;
  const pending = await LocalNotifications.getPending();
  const ours = pending.notifications.filter((n) => isReminderId(n.id));
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
  if (!plan.length) return;
  await LocalNotifications.schedule({
    notifications: plan.map((r) => ({ id: r.id, title: r.title, body: r.body, schedule: { at: r.at, allowWhileIdle: true }, ...PLAIN, extra: { kind: r.kind } })),
  });
}

// ---------- rest alert ----------
/** One id for the rest alert, outside the reminders' range, so the two never cancel each other. */
const REST_ID = 9500;

/**
 * Shows "Rest over" at the end of a rest while the app is in the background. Never asks for permission here:
 * that happens when the first rest starts (`askRestAlerts()`).
 */
export async function scheduleRestAlert(a: { at: number; title: string; body: string } | null) {
  if (!a || !(await notificationsAllowed(false))) return;
  try {
    await LocalNotifications.schedule({ notifications: [{ id: REST_ID, title: a.title, body: a.body, schedule: { at: new Date(a.at), allowWhileIdle: true }, ...PLAIN }] });
  } catch {
    /* the rest still ends on screen */
  }
}
export async function cancelRestAlert() {
  if (!isNative()) return;
  await LocalNotifications.cancel({ notifications: [{ id: REST_ID }] }).catch(() => {});
}
let askedRest = false;
/** Asks once per app start, at the first rest, so the phone can say when a rest ends while it is locked. */
export function askRestAlerts() {
  if (askedRest || !isNative()) return;
  askedRest = true;
  void notificationsAllowed(true);
}

// ---------- saving files ----------
/** Removes the backups and food logs written for the share sheet: they hold the person's data, and Android may keep them for months. */
export async function dropFiles() {
  if (!isNative()) return;
  const { files } = await Filesystem.readdir({ path: '', directory: Directory.Cache });
  await Promise.all(files.filter((f) => f.name.startsWith(FILE_START)).map((f) => Filesystem.deleteFile({ path: f.name, directory: Directory.Cache })));
}
/** Every file the app writes starts with its name, which is how dropFiles() knows them. */
const FILE_START = 'cals-and-reps-';
/**
 * Saves a text file. The website downloads it. The Android app's WebView can't download, so the file is written
 * to the app's cache and handed to the share sheet, where the user picks Drive, Files, WhatsApp or email. It stays
 * until the next one, because the app it was sent to may still be reading it. An iPhone gets its share sheet too, with
 * "Save to Files" in it: a download from the Home Screen opens over the app and leaves no way back but closing it.
 */
export async function saveText(name: string, text: string, mime: string): Promise<'downloaded' | 'shared' | 'cancelled'> {
  if (isNative()) {
    await dropFiles().catch(() => {});
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try {
      await Share.share({ title: name, files: [uri], dialogTitle: 'Save or send' });
      return 'shared';
    } catch {
      return 'cancelled'; // the user closed the share sheet
    }
  }
  const files = onIos() ? [new File([text], name, { type: mime })] : [];
  if (files.length && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files });
      return 'shared';
    } catch (e) {
      // Closed without choosing, or tapped twice while it is open. Anything else is said to the person, never downloaded.
      if (['AbortError', 'InvalidStateError'].includes((e as Error | null)?.name ?? '')) return 'cancelled';
      throw e;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari asks before it downloads and reads the file after the answer.
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return 'downloaded';
}

/** Sends plain text through the phone's share sheet; on the web, the browser's share, else the clipboard. */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  try {
    if (isNative()) {
      await Share.share({ title, text, dialogTitle: 'Send list' });
      return 'shared';
    }
    if (typeof navigator.share === 'function') {
      await navigator.share({ title, text });
      return 'shared';
    }
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch (e) {
    // Closing the share sheet is not a failure; a blocked clipboard or a broken share is.
    const name = (e as { name?: string } | null)?.name;
    const msg = String((e as { message?: string } | null)?.message ?? e);
    return name === 'AbortError' || /cancel/i.test(msg) ? 'cancelled' : 'failed';
  }
}
