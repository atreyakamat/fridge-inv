import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Snowflake } from "lucide-react";
import { apiRequest, signInServiceReady } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { User } from "../types";

const field = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20";

/** First run only: create the administrator. Everything else is added from the normal screens. */
export function SetupWizardPage() {
  const navigate = useNavigate();
  const { completeSetupLogin, setSetupInProgress } = useAuth();
  const [form, setForm] = useState({ full_name: "", email: "", password: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(true);

  const check = useCallback(() => {
    void signInServiceReady().then(setReady);
  }, []);
  useEffect(check, [check]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const admin = await apiRequest<User>("/setup/admin", {
        method: "POST",
        body: JSON.stringify({
          full_name: form.full_name.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
        }),
      });
      completeSetupLogin(admin);
      setSetupInProgress(false);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the account.");
      check();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F9FC] px-4 py-8">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0b2a5b] text-teal-300">
            <Snowflake className="h-6 w-6" />
          </span>
          <h1 className="mt-3 text-xl font-semibold text-slate-900">Create your admin account</h1>
          <p className="mt-1 text-sm text-slate-500">You do this once. You add fridges and people afterwards.</p>
        </div>

        {!ready && (
          <div role="alert" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">One step is left in Supabase</p>
            <p className="mt-1">
              The <code>lab-users</code> function is not deployed, so accounts cannot be created yet. In Supabase open Edge
              Functions, deploy it with that exact name, and turn off Verify JWT.
            </p>
            <button type="button" onClick={check} className="mt-2 font-semibold underline">Check again</button>
          </div>
        )}

        <form onSubmit={submit} className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <label htmlFor="setup-full_name" className="block text-sm font-medium text-slate-700">
            Your name{" "}
            <input required minLength={2} autoComplete="name" value={form.full_name} id="setup-full_name" onChange={set("full_name")} className={field} />
          </label>
          <label htmlFor="setup-email" className="block text-sm font-medium text-slate-700">
            Email{" "}
            <input required type="email" autoComplete="username" value={form.email} id="setup-email" onChange={set("email")} className={field} />
          </label>
          <label htmlFor="setup-password" className="block text-sm font-medium text-slate-700">
            Password (8 characters or more){" "}
            <input required minLength={8} maxLength={72} type={show ? "text" : "password"} autoComplete="new-password" value={form.password} id="setup-password" onChange={set("password")} className={field} />
          </label>
          <label htmlFor="setup-confirm" className="block text-sm font-medium text-slate-700">
            Password again{" "}
            <input required type={show ? "text" : "password"} autoComplete="new-password" value={form.confirm} id="setup-confirm" onChange={set("confirm")} className={field} />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password
          </label>
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-teal-600 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60">
            {busy ? "Creating…" : "Create account"}
          </button>
        </form>
      </div>
    </div>
  );
}
