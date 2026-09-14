export type AppLockConfig = {
  enabled: boolean;
  method: "pin" | "password";
  hash: string;
  autoLock: "immediately" | "1m" | "5m" | "15m";
  featureLocks: Record<string, boolean>;
  backupHashes: string[];
};

const KEY = "jiv:privacy-settings:v1";

export const defaultAppLock: AppLockConfig = {
  enabled: false,
  method: "pin",
  hash: "",
  autoLock: "immediately",
  featureLocks: {},
  backupHashes: [],
};

export function getAppLock(): AppLockConfig {
  if (typeof window === "undefined") return defaultAppLock;
  try { return { ...defaultAppLock, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; }
  catch { return defaultAppLock; }
}

export function setAppLock(config: AppLockConfig) {
  localStorage.setItem(KEY, JSON.stringify(config));
  window.dispatchEvent(new Event("jiv:privacy-settings"));
}

export async function hashSecret(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function generateBackupCodes(count = 8) {
  return Array.from({ length: count }, () => {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  });
}
