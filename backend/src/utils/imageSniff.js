/**
 * 파일 앞부분의 바이트로 이미지 형식을 알아낸다. 저장할 때 적힌 Content-Type이나 파일 이름 확장자를 믿지 않는다.
 * 글 파일 보기(GET /posts/file/view)가 이미지만 내보내는 데 쓴다. 올릴 수 있는 이미지 형식(_s3/postMulter.js)과 같다.
 * SVG는 스크립트를 담을 수 있어 이미지로 보지 않는다.
 */
const startsWith = (bytes, signature, offset = 0) =>
  bytes.length >= offset + signature.length && signature.every((value, index) => bytes[offset + index] === value);

const ascii = (text) => [...text].map((char) => char.charCodeAt(0));

/**
 * @param {Buffer|Uint8Array|null|undefined} bytes
 * @returns {"image/png"|"image/jpeg"|"image/gif"|"image/webp"|null} 이미지가 아니면 null
 */
export const sniffImageMime = (bytes) => {
  if (!bytes || typeof bytes.length !== "number") return null;
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, ascii("GIF87a")) || startsWith(bytes, ascii("GIF89a"))) return "image/gif";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "image/webp";
  return null;
};
