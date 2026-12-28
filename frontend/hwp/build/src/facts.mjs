/** 한글 파일을 엔진에 넘기기 전에 볼 것. 보는 쪽(worker.mjs)과 고치는 쪽(plugin.mjs)이 함께 쓴다. */
import { inspectHwp5WithWasm } from "@ieum/main/hwp5-file";
import { entryData, zipEntries } from "@ieum/main/tab-widths";
import { hasTrackedChanges, withoutTrackedChanges } from "@ieum/main/tracked-changes";
import { Buffer } from "buffer";

/** ZIP이면 hwpx다 */
export const formatOf = (bytes) => (bytes[0] === 0x50 && bytes[1] === 0x4b ? "hwpx" : "hwp");

/** 배포용 문서: 만든 사람이 고치지 못하게 한 문서다. 엔진은 고칠 수 있는 문서로 바꿔 연다. */
export const isLocked = (bytes) => {
  if (formatOf(bytes) !== "hwp") return false;
  try {
    return inspectHwp5WithWasm(bytes).info.distribution;
  } catch {
    return false;
  }
};

/** hwpx는 고친 기록을 머리(header.xml)에 적는다. 엔진은 지금 내용만 읽고 그 기록은 쓰지 않는다. */
const keepsChanges = (bytes) => {
  try {
    const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const head = zipEntries(zip)?.entries.find(({ name }) => name === "Contents/header.xml");
    return /<(?:\w+:)?trackChange[\s>]/.test(String((head && entryData(zip, head)) || ""));
  } catch {
    return false;
  }
};

/** 엔진이 읽을 파일. 변경 추적이 든 파일은 지운 글까지 섞여 읽히므로 지금 내용만 남긴다. */
export const readable = (bytes) => {
  if (formatOf(bytes) === "hwpx") return { bytes, tracked: keepsChanges(bytes) };
  const tracked = hasTrackedChanges(bytes);
  return { bytes: (tracked && withoutTrackedChanges(bytes)) || bytes, tracked };
};
