export type ExpiryOption = "off" | "1h" | "24h" | "7d";

const expiryMs: Record<Exclude<ExpiryOption, "off">, number> = {
  "1h": 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
};

export function getExpiry(pairId: string): ExpiryOption {
  const value = localStorage.getItem(`jiv:expiry:${pairId}`);
  return value === "1h" || value === "24h" || value === "7d" ? value : "off";
}

export function setExpiry(pairId: string, value: ExpiryOption) {
  localStorage.setItem(`jiv:expiry:${pairId}`, value);
  window.dispatchEvent(new Event("jiv:chat-preferences"));
}

export function expiryTimestamp(option: ExpiryOption) {
  if (option === "off") return null;
  return new Date(Date.now() + expiryMs[option]).toISOString();
}

export type ChatTheme = "default" | "rose" | "sage" | "butter";

export function getChatTheme(pairId: string): ChatTheme {
  const value = localStorage.getItem(`jiv:theme:${pairId}`);
  return value === "rose" || value === "sage" || value === "butter" ? value : "default";
}

export function setChatTheme(pairId: string, value: ChatTheme) {
  localStorage.setItem(`jiv:theme:${pairId}`, value);
  window.dispatchEvent(new Event("jiv:chat-preferences"));
}
