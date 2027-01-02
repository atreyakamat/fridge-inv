import { useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { checkForUpdate, type Update } from "../../updates";

const style = "mb-3 flex w-full items-center gap-3 rounded-2xl bg-teal-200 p-4 text-left text-base font-medium text-teal-900";

export function UpdateBanner() {
  const [update, setUpdate] = useState<Update | null>(null);

  useEffect(() => {
    void checkForUpdate().then(setUpdate);
  }, []);

  if (!update) return null;
  if (update.kind === "apk") {
    return (
      <a href={update.url} target="_blank" rel="noreferrer" className={style}>
        <Download className="h-5 w-5" /> New app version. Tap to download.
      </a>
    );
  }
  return (
    <button type="button" onClick={() => void update.apply()} className={style}>
      <RefreshCw className="h-5 w-5" /> Update ready. Tap to restart.
    </button>
  );
}
