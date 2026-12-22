/**
 * 색 값을 한 가지 모양으로 맞춘다.
 *
 * 브라우저는 style에 넣은 `#ffec99`를 `rgb(255, 236, 153)`으로 돌려준다. 그대로 저장하면
 * 열고 저장할 때마다 색 표기가 바뀌어, 고치지 않은 글이 달라진 것처럼 보인다.
 * 불투명한 rgb()는 #rrggbb로 되돌리고, 나머지(색 이름·rgba·hsl·var())는 손대지 않는다.
 */
const RGB = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*1(?:\.0+)?\s*)?\)$/i;

const toHex = (channel: string): string | null => {
  const n = Number(channel);
  if (!Number.isInteger(n) || n < 0 || n > 255) return null;
  return n.toString(16).padStart(2, "0");
};

export const normalizeCssColor = (
  value: string | null | undefined
): string | null => {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return null;
  const match = trimmed.match(RGB);
  if (!match) return trimmed;
  const parts = [toHex(match[1]), toHex(match[2]), toHex(match[3])];
  if (parts.some((p) => p === null)) return trimmed;
  return `#${parts.join("")}`;
};
