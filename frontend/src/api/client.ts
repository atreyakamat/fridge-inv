/**
 * The screens call `apiRequest` with REST-style paths. Reads and most writes go
 * to the `lv_api` database function; anything that creates or removes a sign-in
 * goes through Supabase Auth or the `lab-users` Edge Function.
 */
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { isNativeApp } from "../native";
import type { User } from "../types";
import { signInEmail, supabase } from "./supabase";

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

type Params = Record<string, string | number | boolean | undefined | null>;
type Body = Record<string, unknown>;

const OFFLINE = "Could not reach the server. Check your internet connection and try again.";

async function database<T>(method: string, path: string, params: Params = {}, body: Body = {}): Promise<T> {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  const { data, error, status } = await supabase.rpc("lv_api", {
    p_method: method,
    p_path: path,
    p_params: clean,
    p_body: body,
  });
  if (error) {
    if (!status) throw new ApiError(OFFLINE, 0);
    let detail: unknown = error.message;
    try {
      if (error.details) detail = JSON.parse(error.details);
    } catch {
      // not a structured error; keep the message
    }
    throw new ApiError(error.message, status, detail);
  }
  return data as T;
}

async function manageUsers<T>(action: string, data: Body = {}, userId?: number): Promise<T> {
  const { data: result, error } = await supabase.functions.invoke("lab-users", {
    body: { action, userId, data },
  });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const response = error.context as Response;
      const payload = await response.json().catch(() => null);
      throw new ApiError(payload?.detail || `Request failed (${response.status})`, response.status, payload?.detail);
    }
    throw new ApiError(OFFLINE, 0);
  }
  return result as T;
}

async function signIn(username: string, password: string): Promise<User> {
  const { error } = await supabase.auth.signInWithPassword({ email: signInEmail(username), password });
  if (error) {
    if (!error.status) throw new ApiError(OFFLINE, 0);
    throw new ApiError(error.status === 400 ? "Incorrect username or password" : error.message, error.status);
  }
  try {
    return await database<User>("GET", "/auth/me");
  } catch (err) {
    await signOut();
    throw err;
  }
}

export async function hasSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session);
}

export async function signOut(): Promise<void> {
  // "local" signs out this device only and works without a connection.
  await supabase.auth.signOut({ scope: "local" });
}

async function changePassword(current: string, next: string): Promise<void> {
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) throw new ApiError("Please sign in again.", 401);
  const check = await supabase.auth.signInWithPassword({ email, password: current });
  if (check.error) throw new ApiError("Current password is incorrect", 400);
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) throw new ApiError(error.message, error.status ?? 400);
  await database("POST", "/auth/password-changed");
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: string; params?: Params } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const body: Body = options.body ? JSON.parse(options.body) : {};
  const userId = Number(/^\/users\/(\d+)$/.exec(path)?.[1]) || undefined;

  if (method === "POST" && path === "/auth/login") {
    return (await signIn(String(body.username), String(body.password))) as T;
  }
  if (method === "POST" && path === "/auth/change-password") {
    return (await changePassword(String(body.current_password), String(body.new_password))) as T;
  }
  if (method === "POST" && path === "/setup/admin") {
    await manageUsers("bootstrap", body);
    return (await signIn(String(body.username), String(body.password))) as T;
  }
  if (method === "POST" && path === "/users") return manageUsers<T>("create", body);
  if (method === "PATCH" && userId) return manageUsers<T>("update", body, userId);
  if (method === "DELETE" && userId) return manageUsers<T>("delete", {}, userId);

  return database<T>(method, path, options.params, body);
}

export async function downloadCsv(path: string, filename: string): Promise<void> {
  // The byte-order mark makes Excel read names with accents correctly.
  const csv = "\uFEFF" + (await database<string>("GET", path));
  if (isNativeApp) {
    // Android WebViews ignore download links, so save the file and open the share sheet.
    const { uri } = await Filesystem.writeFile({
      path: filename,
      data: csv,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: filename, files: [uri] });
    return;
  }
  const url = window.URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
