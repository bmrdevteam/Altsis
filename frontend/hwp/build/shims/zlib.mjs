/** node:zlib 대신. 이음오피스의 저장 코드가 부르는 것만 둔다. */
import { Buffer } from "buffer";
import { deflate, deflateRaw, inflateRaw } from "pako";

const TABLE = Int32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
export const crc32 = (data, start = 0) => {
  let c = ~start;
  for (const byte of data) c = TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
};
export const deflateSync = (data) => Buffer.from(deflate(data));
export const deflateRawSync = (data) => Buffer.from(deflateRaw(data));
export const inflateRawSync = (data, { maxOutputLength = Infinity } = {}) => {
  const out = inflateRaw(data);
  if (!out || out.length > maxOutputLength) throw new RangeError("inflate");
  return Buffer.from(out);
};
