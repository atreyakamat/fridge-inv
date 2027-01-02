import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { isNativeApp } from "./native";

/** Raise this when a change needs a new APK (a new plugin or Android setting). CI reads it. */
export const NATIVE_VERSION = 1;
export const BUILD = Number(import.meta.env.VITE_BUILD_NUMBER ?? 0);

const LATEST = "https://api.github.com/repos/atreyakamat/fridge-inv/releases/latest";

export type Update =
  | { kind: "ready"; apply: () => Promise<void> } // new screens, already downloaded
  | { kind: "apk"; url: string }; // needs a new install

interface Asset {
  name: string;
  browser_download_url: string;
}

async function find(): Promise<Update | null> {
  const res = await fetch(LATEST);
  if (!res.ok) return null;
  const release: { tag_name: string; assets: Asset[] } = await res.json();
  const latest = Number(/^build-(\d+)$/.exec(release.tag_name)?.[1]);
  if (!(latest > BUILD)) return null;

  const web = release.assets.find((a) => a.name === `web-n${NATIVE_VERSION}.zip`);
  if (!web) {
    const apk = release.assets.find((a) => a.name === "labvault.apk");
    return apk ? { kind: "apk", url: apk.browser_download_url } : null;
  }

  const version = String(latest);
  const saved = (await CapacitorUpdater.list()).bundles.find((b) => b.version === version);
  if (saved?.status === "error") return null; // it failed to start once; wait for the next build
  const bundle = saved ?? (await CapacitorUpdater.download({ url: web.browser_download_url, version }));
  // Takes effect by itself the next time the app is closed or sent to the background.
  await CapacitorUpdater.next({ id: bundle.id });
  return { kind: "ready", apply: () => CapacitorUpdater.set({ id: bundle.id }) };
}

let running: Promise<Update | null> | null = null;

export function checkForUpdate(): Promise<Update | null> {
  if (!isNativeApp || !BUILD) return Promise.resolve(null);
  running ??= find()
    .catch(() => null) // offline: try again next time
    .finally(() => (running = null));
  return running;
}
