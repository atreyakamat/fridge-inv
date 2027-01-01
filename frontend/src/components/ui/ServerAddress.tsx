import { useState } from "react";
import { setStoredToken } from "../../api/client";
import { getServerUrl, saveServerUrl } from "../../native";

/** Android app only: which LabVault server to talk to. */
export function ServerAddress() {
  const current = getServerUrl();
  const [editing, setEditing] = useState(!current);
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);

  if (!editing) {
    return (
      <p className="mt-4 text-center text-xs text-slate-500 break-all">
        Server: {current}{" "}
        <button type="button" onClick={() => setEditing(true)} className="min-h-11 px-2 font-semibold text-teal-700 underline">
          Change
        </button>
      </p>
    );
  }

  return (
    <form
      className="mt-4 rounded-2xl border border-slate-200 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          saveServerUrl(value);
          setStoredToken(null);
          window.location.replace("/");
        } catch (err) {
          setError(err instanceof Error ? err.message : "That address is not valid");
        }
      }}
    >
      <label htmlFor="server" className="block text-sm font-medium text-slate-700 mb-1.5">
        Server address
      </label>
      <input
        id="server"
        type="url"
        inputMode="url"
        autoCapitalize="none"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="https://your-lab.onrender.com"
        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
      />
      {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
      <button type="submit" className="mt-3 w-full rounded-lg bg-teal-600 px-4 py-3 text-sm font-medium text-white">
        Save server address
      </button>
    </form>
  );
}
