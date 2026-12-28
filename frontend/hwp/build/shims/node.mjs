/** node:crypto·node:fs·node:path·node:module과 cfb 대신. 파일을 읽는 자리는 묶음에 담긴 hwp5 엔진 하나뿐이다. */
import { sha1 } from "@noble/hashes/legacy.js";
import { bytesToHex, concatBytes } from "@noble/hashes/utils.js";
import hwp5 from "virtual:hwp5";

const engine = Uint8Array.from(atob(hwp5), (char) => char.charCodeAt(0));

export const createHash = () => {
  const parts = [];
  const hash = {
    update: (data) => {
      parts.push(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
      return hash;
    },
    digest: () => bytesToHex(sha1(concatBytes(...parts))),
  };
  return hash;
};
export const existsSync = () => true;
export const readFileSync = () => engine;
export const join = (...parts) => parts.join("/");
export const createRequire = () => ({ resolve: (name) => name });
const absent = () => {
  throw new Error("cfb");
};
/** hwp5 엔진이 돌지 못할 때만 쓰는 길이다. 여기서는 되살리지 않고 엔진이 쓴 그대로 둔다. */
export const read = absent;
export const write = absent;
export const find = absent;
