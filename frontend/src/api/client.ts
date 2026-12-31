import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { getApiBase, isNativeApp } from "../native";

const TOKEN_KEY = "labvault_access_token";

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

function buildQuery(params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      sp.append(k, String(v));
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : "";
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { params?: Record<string, string | number | boolean | undefined | null> } = {}
): Promise<T> {
  const { params, headers, ...rest } = options;
  const token = getStoredToken();

  const mergedHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(headers as Record<string, string>),
  };
  if (token) {
    mergedHeaders["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${getApiBase()}${path}${buildQuery(params)}`, {
    ...rest,
    headers: mergedHeaders,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let detail: unknown = data;
    if (data && typeof data === "object" && "detail" in data) {
      const rawDetail = (data as { detail: unknown }).detail;
      detail = rawDetail;
      if (typeof rawDetail === "string") {
        message = rawDetail;
      } else if (rawDetail && typeof rawDetail === "object" && "message" in rawDetail) {
        message = String((rawDetail as { message: unknown }).message);
      } else if (Array.isArray(rawDetail) && rawDetail.length > 0) {
        const first = rawDetail[0] as { msg?: string; loc?: string[] };
        message = first.msg ? `${first.loc?.slice(1).join(".") || "Field"}: ${first.msg}` : message;
      }
    }
    throw new ApiError(message, response.status, detail);
  }

  return data as T;
}

export async function downloadCsv(path: string, filename: string): Promise<void> {
  const token = getStoredToken();
  const response = await fetch(`${getApiBase()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new ApiError(`Export failed (${response.status})`, response.status);
  }
  if (isNativeApp) {
    // Android WebViews ignore download links, so save the file and open the share sheet.
    const { uri } = await Filesystem.writeFile({
      path: filename,
      data: await response.text(),
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: filename, files: [uri] });
    return;
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
