import { Capacitor } from "@capacitor/core";

export const isNativeApp = Capacitor.isNativePlatform();

const SERVER_KEY = "labvault_server_url";
const BUILD_API_BASE: string = import.meta.env.VITE_API_BASE_URL || "/api/v1";

/** The web app uses the build-time path. The Android app may override it on the sign-in screen. */
export function getApiBase(): string {
  return (isNativeApp && localStorage.getItem(SERVER_KEY)) || BUILD_API_BASE;
}

export function getServerUrl(): string {
  const base = getApiBase();
  return base.startsWith("http") ? base.replace(/\/api\/v1\/?$/, "") : "";
}

export function saveServerUrl(input: string): void {
  const url = input.trim().replace(/\/+$/, "").replace(/\/api\/v1$/, "");
  if (!/^https:\/\/[^\s/]+/.test(url)) {
    throw new Error("Enter the full address, starting with https://");
  }
  localStorage.setItem(SERVER_KEY, `${url}/api/v1`);
}
