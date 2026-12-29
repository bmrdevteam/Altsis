/** 그림의 내용 ↔ data: 주소 */
const CHUNK = 0x8000;

export const dataUrl = (bytes: Uint8Array, type: string): string => {
  let text = "";
  for (let at = 0; at < bytes.length; at += CHUNK) text += String.fromCharCode(...Array.from(bytes.subarray(at, at + CHUNK)));
  return `data:${type};base64,${btoa(text)}`;
};

export const bytesOfUrl = (url: string): { type: string; bytes: Uint8Array } | null => {
  const match = /^data:([^;,]+);base64,([\s\S]*)$/.exec(url);
  return match && { type: match[1], bytes: Uint8Array.from(atob(match[2]), (letter) => letter.charCodeAt(0)) };
};
