import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { isNativeApp } from "../../native";

const LATEST = "https://api.github.com/repos/atreyakamat/fridge-inv/releases/latest";
const installed = Number(import.meta.env.VITE_BUILD_NUMBER ?? 0);

/** Offers the newer APK when one has been published. */
export function UpdateBanner() {
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!isNativeApp || !installed) return;
    fetch(LATEST)
      .then((r) => (r.ok ? r.json() : null))
      .then((release) => {
        const build = Number(/^build-(\d+)$/.exec(release?.tag_name ?? "")?.[1]);
        const apk = release?.assets?.find((a: { name: string }) => a.name === "labvault.apk");
        if (build > installed && apk) setUrl(apk.browser_download_url);
      })
      .catch(() => {}); // offline: try again next time
  }, []);

  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mb-3 flex items-center gap-3 rounded-2xl bg-teal-700 p-4 text-white">
      <Download className="h-5 w-5" />
      <span className="text-base font-medium">Update available. Tap to download.</span>
    </a>
  );
}
