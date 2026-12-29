/** Altsis의 세 키. Alt 학교의 기본, Shift 함께 쓰기, Ctrl AI 비서 Alter */
export const KEYS = ["alt", "shift", "ctrl"] as const;
export type TKey = (typeof KEYS)[number];
export const KEY_NAME: Record<TKey, string> = { alt: "Alt", shift: "Shift", ctrl: "Ctrl" };
