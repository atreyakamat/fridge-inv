import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

export const isNativeApp = Capacitor.isNativePlatform();

// The phone app gets its own screens. "?app=1" previews them in a browser.
const preview = new URLSearchParams(window.location.search).get("app");
if (preview !== null) sessionStorage.setItem("labvault.appView", preview);
export const isAppView = isNativeApp || sessionStorage.getItem("labvault.appView") === "1";

// Android's back button steps back one screen, and leaves the app from the first one.
if (isNativeApp) {
  void App.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else void App.exitApp();
  });
}
