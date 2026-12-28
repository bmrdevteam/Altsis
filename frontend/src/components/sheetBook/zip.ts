/**
 * xlsx는 XML 파일 몇 개를 묶은 ZIP이다. 브라우저에 들어 있는 압축 풀개만 써서 읽고 쓴다.
 */
type TTransform = { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> };
type TTransformClass = new (format: string) => TTransform;

/** 압축을 푼 크기의 상한. 작은 파일이 아주 크게 부푸는 것을 막는다. */
const MAX_UNPACKED = 120 * 1024 * 1024;
const MAX_ENTRIES = 5000;
const STORED = 0;
const DEFLATED = 8;

const [LOCAL, CENTRAL, END] = [0x04034b50, 0x02014b50, 0x06054b50];
const UTF8_NAMES = 0x0800;
/** 1980-01-01. 같은 내용이면 같은 파일이 나오게 고정한다. */
const DOS_DATE = (1 << 5) | 1;

const transformClass = (name: "CompressionStream" | "DecompressionStream"): TTransformClass | undefined =>
  (globalThis as unknown as Record<string, TTransformClass | undefined>)[name];

const joined = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

const through = async (bytes: Uint8Array, { readable, writable }: TTransform, limit = Infinity): Promise<Uint8Array> => {
  const writer = writable.getWriter();
  const writing = writer.write(bytes).then(() => writer.close());
  writing.catch(() => undefined); // 깨진 자료의 오류는 아래 읽는 쪽에서 난다
  const reader = readable.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let step = await reader.read(); !step.done; step = await reader.read()) {
    size += step.value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("ZIP_TOO_LARGE");
    }
    parts.push(step.value);
  }
  await writing;
  return joined(parts);
};

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

export type TZipReader = {
  /** 안에 든 파일의 이름(폴더는 뺀다) */
  names: string[];
  has: (name: string) => boolean;
  /** 글로 읽는다. 없으면 빈 글 */
  text: (name: string) => Promise<string>;
  bytes: (name: string) => Promise<Uint8Array>;
};

/** @throws Error ZIP_INVALID(ZIP이 아님)·ZIP_TOO_LARGE·ZIP_UNSUPPORTED(브라우저가 풀지 못함) */
export const openZip = (bytes: Uint8Array): TZipReader => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && end > bytes.length - 22 - 65536 && view.getUint32(end, true) !== END) end -= 1;
  if (end < 0 || view.getUint32(end, true) !== END) throw new Error("ZIP_INVALID");
  const count = view.getUint16(end + 10, true);
  if (count > MAX_ENTRIES) throw new Error("ZIP_TOO_LARGE");

  const names = new TextDecoder();
  const entries = new Map<string, { method: number; start: number; size: number }>();
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== CENTRAL) throw new Error("ZIP_INVALID");
    const [nameLength, extra, note] = [28, 30, 32].map((offset) => view.getUint16(at + offset, true));
    const name = names.decode(bytes.subarray(at + 46, at + 46 + nameLength)).replace(/^\//, "");
    entries.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), start: view.getUint32(at + 42, true) });
    at += 46 + nameLength + extra + note;
  }

  let unpacked = 0;
  const read = async (name: string): Promise<Uint8Array> => {
    const entry = entries.get(name);
    if (!entry) return new Uint8Array();
    const { start, size, method } = entry;
    if (start + 30 > bytes.length || view.getUint32(start, true) !== LOCAL) throw new Error("ZIP_INVALID");
    const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    const packed = bytes.subarray(from, from + size);
    if (method !== STORED && method !== DEFLATED) throw new Error("ZIP_UNSUPPORTED");
    const Inflate = transformClass("DecompressionStream");
    if (method === DEFLATED && !Inflate) throw new Error("ZIP_UNSUPPORTED");
    const out = method === DEFLATED && Inflate ? await through(packed, new Inflate("deflate-raw"), MAX_UNPACKED - unpacked) : packed;
    unpacked += out.length;
    if (unpacked > MAX_UNPACKED) throw new Error("ZIP_TOO_LARGE");
    return out;
  };

  return {
    names: Array.from(entries.keys()).filter((name) => !name.endsWith("/")),
    has: (name) => entries.has(name),
    text: async (name) => new TextDecoder().decode(await read(name)),
    bytes: read,
  };
};

/** 묶을 파일 하나. 그림은 bytes로 준다 */
export type TZipFile = { name: string; text?: string; bytes?: Uint8Array };

export const packZip = async (files: TZipFile[]): Promise<Uint8Array> => {
  const Deflate = transformClass("CompressionStream");
  const encoder = new TextEncoder();
  const body: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const raw = file.bytes ?? encoder.encode(file.text);
    const packed = Deflate ? await through(raw, new Deflate("deflate-raw")) : raw;
    // 두 머리말에 똑같이 들어가는 부분: 버전·이름 표시·압축 방식·시각·검사 값·크기
    const shared = (view: DataView, from: number) => {
      view.setUint16(from, 20, true);
      view.setUint16(from + 2, UTF8_NAMES, true);
      view.setUint16(from + 4, Deflate ? DEFLATED : STORED, true);
      view.setUint16(from + 8, DOS_DATE, true);
      view.setUint32(from + 10, crc32(raw), true);
      view.setUint32(from + 14, packed.length, true);
      view.setUint32(from + 18, raw.length, true);
      view.setUint16(from + 22, name.length, true);
    };
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, LOCAL, true);
    shared(local, 4);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, CENTRAL, true);
    central.setUint16(4, 20, true);
    shared(central, 6);
    central.setUint32(42, offset, true);
    body.push(new Uint8Array(local.buffer), name, packed);
    index.push(new Uint8Array(central.buffer), name);
    offset += 30 + name.length + packed.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, END, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, index.reduce((sum, part) => sum + part.length, 0), true);
  end.setUint32(16, offset, true);
  return joined([...body, ...index, new Uint8Array(end.buffer)]);
};
