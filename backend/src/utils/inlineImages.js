import crypto from "crypto";

/**
 * 마크다운/HTML 본문에 박힌 `data:image/...;base64,...` 이미지를 찾고 바꾸는 순수 헬퍼.
 * 기안문(docResponse) 본문에서 base64 이미지를 업로드 URL로 옮기는 마이그레이션에서 쓴다.
 */

/** 업로드 화이트리스트(postMulter)와 같은 이미지 형식만 다룬다 */
const MIME_EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const DATA_IMAGE_RE =
  /data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})/g;

/**
 * @param {string} text
 * @returns {{ dataUrl: string, mime: string, base64: string }[]} 본문 순서대로 (중복 포함)
 */
export const findInlineImages = (text) => {
  if (typeof text !== "string" || !text.includes("data:image/")) return [];
  const out = [];
  for (const m of text.matchAll(DATA_IMAGE_RE)) {
    out.push({ dataUrl: m[0], mime: m[1].toLowerCase(), base64: m[2] });
  }
  return out;
};

export const hasInlineImage = (text) => findInlineImages(text).length > 0;

/**
 * @param {{ mime: string, base64: string }} image
 * @returns {{ buffer: Buffer, mime: string, ext: string, hash: string } | null}
 *   업로드할 수 없는 형식(svg 등)이나 빈 데이터면 null
 */
export const decodeInlineImage = ({ mime, base64 }) => {
  const ext = MIME_EXT[mime];
  if (!ext || !base64) return null;
  const buffer = Buffer.from(base64, "base64");
  if (!buffer.length) return null;
  const hash = crypto.createHash("sha256").update(buffer).digest("hex");
  return { buffer, mime: mime === "image/jpg" ? "image/jpeg" : mime, ext, hash };
};

/**
 * 같은 내용이면 같은 키 → 재실행해도 같은 객체를 덮어쓸 뿐 중복 업로드가 쌓이지 않는다.
 * viewFile은 `{academyId}/posts/...` 키만 허용한다.
 */
export const inlineImageKey = (academyId, { hash, ext }) =>
  `${academyId}/posts/inline_${hash.slice(0, 32)}.${ext}`;

export const inlineImageViewUrl = (serverUrl, key) =>
  `${String(serverUrl).replace(/\/+$/, "")}/api/posts/file/view?key=${encodeURIComponent(key)}`;

/**
 * @param {string} text
 * @param {Map<string, string>} urlByDataUrl dataUrl → 업로드 URL. 없는 항목은 그대로 둔다.
 * @returns {{ text: string, replaced: number, removedBytes: number }}
 */
export const replaceInlineImages = (text, urlByDataUrl) => {
  if (typeof text !== "string" || !text.includes("data:image/")) {
    return { text, replaced: 0, removedBytes: 0 };
  }
  let replaced = 0;
  let removedBytes = 0;
  const next = text.replace(DATA_IMAGE_RE, (dataUrl) => {
    const url = urlByDataUrl.get(dataUrl);
    if (!url) return dataUrl;
    replaced += 1;
    removedBytes += dataUrl.length - url.length;
    return url;
  });
  return { text: next, replaced, removedBytes };
};
