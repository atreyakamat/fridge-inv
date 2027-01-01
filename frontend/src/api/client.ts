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
import { supabase } from "./supabase";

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

const NOT_DEPLOYED =
  "Accounts are not set up yet: deploy the lab-users function in Supabase, with that exact name.";

async function databaseReachable(): Promise<boolean> {
  return database("GET", "/setup/status").then(() => true, () => false);
}

async function callUsers<T>(action: string, data: Body, userId?: number): Promise<T> {
  const { data: result, error } = await supabase.functions.invoke("lab-users", {
    body: { action, userId, data },
  });
  if (!error) return result as T;
  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    const payload = await response.json().catch(() => null);
    if (payload?.detail) throw new ApiError(payload.detail, response.status, payload.detail);
    if (response.status === 404) throw new ApiError(NOT_DEPLOYED, 404);
    if (response.status === 401) {
      throw new ApiError("In Supabase, open the lab-users function and turn off Verify JWT.", 401);
    }
    throw new ApiError(`Request failed (${response.status})`, response.status);
  }
  // A function that does not exist fails the browser's pre-check, which looks like being offline.
  throw new ApiError((await databaseReachable()) ? NOT_DEPLOYED : OFFLINE, 0);
}

/** False only when the sign-in function is clearly missing or misconfigured. */
export async function signInServiceReady(): Promise<boolean> {
  try {
    await callUsers("ping", {});
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    return message !== NOT_DEPLOYED && !message.includes("Verify JWT");
  }
}

/** The database keeps a short handle for each person. It is made from the email, so nobody types it. */
async function manageUsers<T>(action: string, data: Body = {}, userId?: number): Promise<T> {
  if (action !== "create" && action !== "bootstrap") return callUsers<T>(action, data, userId);
  const email = typeof data.email === "string" ? data.email : "";
  const local = email.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "");
  const base = (local.length >= 3 ? local : `user-${local}`).slice(0, 50);
  for (let n = 1; ; n++) {
    try {
      return await callUsers<T>(action, { ...data, username: n === 1 ? base : `${base}${n}` });
    } catch (err) {
      if (n >= 20 || !(err instanceof Error) || err.message !== "Username is already taken") throw err;
    }
  }
}

async function signIn(email: string, password: string): Promise<User> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) {
    if (!error.status) throw new ApiError(OFFLINE, 0);
    throw new ApiError(error.status === 400 ? "Incorrect email or password" : error.message, error.status);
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
    return (await signIn(String(body.email), String(body.password))) as T;
  }
  if (method === "POST" && path === "/auth/change-password") {
    return (await changePassword(String(body.current_password), String(body.new_password))) as T;
  }
  if (method === "POST" && path === "/setup/admin") {
    await manageUsers("bootstrap", body);
    return (await signIn(String(body.email), String(body.password))) as T;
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
