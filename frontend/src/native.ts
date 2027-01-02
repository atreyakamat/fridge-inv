import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";

export const isNativeApp = Capacitor.isNativePlatform();

// The phone app gets its own screens. "?app=1" previews them in a browser.
const preview = new URLSearchParams(window.location.search).get("app");
// Only fixed values are stored, never the text from the address bar.
if (preview === "1") sessionStorage.setItem("labvault.appView", "1");
if (preview === "0") sessionStorage.removeItem("labvault.appView");
export const isAppView = isNativeApp || sessionStorage.getItem("labvault.appView") === "1";

// Android's back button steps back one screen, and leaves the app from the first one.
if (isNativeApp) {
  // Confirms this version starts properly; without it the updater rolls back.
  void CapacitorUpdater.notifyAppReady();
  void App.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else void App.exitApp();
  });
}
