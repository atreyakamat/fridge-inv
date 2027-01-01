import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Snowflake, Lock, User, AlertCircle } from "lucide-react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { isNativeApp } from "../native";
import { ServerAddress } from "../components/ui/ServerAddress";

interface PublicAuthConfig {
  lab_name: string;
  show_demo_logins: boolean;
  demo_accounts: { label: string; username: string; password: string }[];
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [authConfig, setAuthConfig] = useState<PublicAuthConfig>({
    lab_name: "LabVault",
    show_demo_logins: false,
    demo_accounts: [],
  });

  useEffect(() => {
    apiRequest<PublicAuthConfig>("/auth/config")
      .then(setAuthConfig)
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(username, password);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F9FC] px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-7">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#142338] text-teal-400 shadow-sm">
            <Snowflake className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">LabVault</h1>
          <p className="mt-1 text-sm text-slate-500 text-center">
            {authConfig.lab_name !== "LabVault" ? authConfig.lab_name : "Laboratory Sample Storage"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-slate-700 mb-1.5">
                Username or email
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  className="w-full rounded-lg border border-slate-300 pl-10 pr-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-300 pl-10 pr-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-700 transition-colors disabled:opacity-60 mt-1"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          {authConfig.show_demo_logins && authConfig.demo_accounts.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500 mb-2 text-center">Demo quick-fill</p>
              <div className="grid grid-cols-3 gap-2">
                {authConfig.demo_accounts.map((acct) => (
                  <button
                    key={acct.username}
                    type="button"
                    onClick={() => {
                      setUsername(acct.username);
                      setPassword(acct.password);
                      setError(null);
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-400 hover:bg-teal-50"
                  >
                    {acct.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {isNativeApp && <ServerAddress />}

        <p className="mt-6 text-center text-xs text-slate-400">
          Need an account? Ask your lab administrator.
        </p>
      </div>
    </div>
  );
}
