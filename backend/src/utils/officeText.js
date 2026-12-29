/**
 * 엑셀·한글·워드·파워포인트 파일에서 글을 꺼낸다(#2830). 표는 줄과 칸을 지킨다: 엑셀은 CSV, 문서 안의 표는 탭으로 나눈 줄.
 *
 * xlsx·hwpx·docx·pptx는 XML을 묶은 ZIP이고, hwp(5.0)는 복합 문서(CFB) 안의 압축된 레코드다. 남이 올린 파일이므로
 * 압축을 푼 크기에 상한을 두고(압축 폭탄), 바깥 항목(DTD·외부 개체)은 읽지 않는다.
 */
import zlib from "node:zlib";
import AdmZip from "adm-zip";

const ENTRY_MAX = 40 * 1024 * 1024;
const TOTAL_MAX = 80 * 1024 * 1024;
const SHEET_ROWS_MAX = 5000;
const SHEET_COLS_MAX = 200;

export class OfficeTextError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

const openZip = (buffer) => {
  const zip = new AdmZip(buffer);
  let left = TOTAL_MAX;
  return {
    names: zip.getEntries().map((entry) => entry.entryName),
    read(name) {
      const entry = zip.getEntry(name);
      if (!entry) return "";
      if (entry.header.flags & 1) throw new OfficeTextError("LOCKED");
      const packed = entry.getCompressedData();
      const limit = Math.min(ENTRY_MAX, left);
      if (limit <= 0) throw new OfficeTextError("TOO_BIG");
      let raw = packed;
      if (entry.header.method === 8) {
        try {
          raw = zlib.inflateRawSync(packed, { maxOutputLength: limit });
        } catch (err) {
          throw new OfficeTextError(err?.code === "ERR_BUFFER_TOO_LARGE" ? "TOO_BIG" : "BROKEN");
        }
      }
      left -= raw.length;
      return raw.toString("utf8");
    },
  };
};

/** 다른 풀개(mammoth)에 넘기기 전에, 풀었을 때의 크기가 상한 안인지 본다. 적힌 크기는 속일 수 있어 풀어 본다. */
export const checkUnpackedSize = (buffer) => {
  const zip = openZip(buffer);
  zip.names.filter((name) => !name.endsWith("/")).forEach((name) => zip.read(name));
};

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const codePoint = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
const unescapeXml = (text) =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex, dec, name) =>
    hex ? codePoint(parseInt(hex, 16)) : dec ? codePoint(Number(dec)) : NAMED[name] ?? whole
  );
const attr = (attrs, name) => {
  const hit = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs || "");
  return hit ? unescapeXml(hit[1]) : "";
};
/** 태그와 글을 차례로. 이름은 앞 이름표(w:·hp:)를 뗀다. */
function* xmlTokens(xml) {
  const re = /<(\/?)(?:[\w.-]+:)?([\w.-]+)((?:\s[^<>]*?)?)(\/?)>|([^<]+)/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    if (m[5] !== undefined) yield { text: unescapeXml(m[5]) };
    else yield { name: m[2], attrs: m[3], open: !m[1], close: Boolean(m[1] || m[4]) };
  }
}

const tidy = (text) =>
  text
    .replace(/(?<![ \t])[ \t]+\n/g, "\n") // 앞보기는 같은 자리를 다시 훑지 않게 한다
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** 끝의 빈칸만 뗀다. / +$/는 가운데 긴 빈칸도 칸마다 다시 훑는다. */
const withoutEndSpaces = (text) => {
  let end = text.length;
  while (end && text[end - 1] === " ") end -= 1;
  return text.slice(0, end);
};

/** 문단·표가 있는 XML에서 글을 꺼낸다. 칸은 탭, 줄은 줄바꿈, 칸 안의 문단은 빈칸으로 잇는다. */
const flowText = (xml, { text, para = "p", row = "tr", cell = "tc", breaks = [] }) => {
  const lines = [];
  let out = ""; // 아직 끝나지 않은 줄. 끝난 줄은 lines로 옮겨, 칸 끝을 다듬을 때 문서 전체를 다시 훑지 않는다.
  let inText = 0;
  let cells = 0;
  for (const token of xmlTokens(xml)) {
    if (out.endsWith("\n")) {
      lines.push(out);
      out = "";
    }
    if (token.text !== undefined) {
      if (inText) out += cells ? token.text.replace(/\s+/g, " ") : token.text;
      continue;
    }
    const { name, open, close } = token;
    if (name === text) inText = Math.max(0, inText + (open ? 1 : 0) - (close ? 1 : 0));
    else if (name === cell) {
      if (open) cells += 1;
      if (close) {
        cells -= 1;
        out = `${withoutEndSpaces(out)}${cells ? " " : "\t"}`;
      }
    } else if (name === row && close && !cells) out = `${out.replace(/\t$/, "")}\n`;
    else if (name === para && close) out += cells ? " " : "\n";
    else if (open && breaks.includes(name)) out += cells ? " " : name === "tab" ? "\t" : "\n";
  }
  return tidy(lines.join("") + out);
};

const numbered = (names, pattern) =>
  names
    .map((name) => ({ name, n: Number(pattern.exec(name)?.[1]) }))
    .filter((one) => Number.isFinite(one.n))
    .sort((a, b) => a.n - b.n)
    .map((one) => one.name);

export const docxText = (buffer) => flowText(openZip(buffer).read("word/document.xml"), { text: "t", breaks: ["br", "tab"] });

export const hwpxText = (buffer) => {
  const zip = openZip(buffer);
  return numbered(zip.names, /^Contents\/section(\d+)\.xml$/i)
    .map((name) => flowText(zip.read(name), { text: "t", breaks: ["lineBreak", "tab"] }))
    .join("\n\n")
    .trim();
};

export const pptxText = (buffer) => {
  const zip = openZip(buffer);
  return numbered(zip.names, /^ppt\/slides\/slide(\d+)\.xml$/)
    .map((name, i) => `[${i + 1}]\n${flowText(zip.read(name), { text: "t", breaks: ["br"] })}`)
    .join("\n\n")
    .trim();
};

/* ── 엑셀 ─────────────────────────────────────────── */

const columnIndex = (ref) => {
  const letters = /^[A-Z]+/.exec(ref || "")?.[0] || "";
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
};
const csvCell = (value) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/** 글 조각(si·is)의 글. 읽는 법(rPh)은 뺀다. */
const richText = (xml) => {
  let out = "";
  let inText = false;
  let phonetic = false;
  for (const token of xmlTokens(xml)) {
    if (token.text !== undefined) out += inText && !phonetic ? token.text : "";
    else if (token.name === "t") inText = token.open && !token.close;
    else if (token.name === "rPh") phonetic = token.open && !token.close;
  }
  return out;
};

const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
/** 칸 서식 번호 → 날짜 서식인가. */
const dateStyles = (xml) => {
  const custom = new Map([...xml.matchAll(/<numFmt\s([^>]*)\/?>/g)].map((m) => [Number(attr(m[1], "numFmtId")), attr(m[1], "formatCode")]));
  const looksDate = (code) => /[ymdhs]/i.test(String(code || "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] || "";
  return [...xfs.matchAll(/<xf\s([^>]*)>/g)].map((m) => {
    const id = Number(attr(m[1], "numFmtId"));
    return DATE_IDS.has(id) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58) || looksDate(custom.get(id));
  });
};
const two = (n) => String(n).padStart(2, "0");
/** 엑셀 날짜 수 → 벽시계 글(시간대 없음). */
const serialDate = (serial, date1904) => {
  const days = date1904 ? serial + 1462 : serial;
  const at = new Date(Math.round((days - 25569) * 86400) * 1000);
  if (Number.isNaN(at.getTime())) return String(serial);
  const time = `${two(at.getUTCHours())}:${two(at.getUTCMinutes())}`;
  if (serial < 1) return time;
  const day = `${at.getUTCFullYear()}-${two(at.getUTCMonth() + 1)}-${two(at.getUTCDate())}`;
  return time === "00:00" ? day : `${day} ${time}`;
};

const sheetRows = (xml, { strings, dates, date1904 }) => {
  const rows = [];
  for (const rowHit of xml.matchAll(/<(?:\w+:)?row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
    if (rows.length >= SHEET_ROWS_MAX) break;
    const row = [];
    let next = 0;
    for (const m of rowHit[1].matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const at = columnIndex(attr(m[1], "r"));
      const col = at >= 0 ? at : next;
      next = col + 1;
      if (col >= SHEET_COLS_MAX || !m[2]) continue;
      const type = attr(m[1], "t");
      const raw = unescapeXml(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(m[2])?.[1] || "");
      let value = raw;
      if (type === "s") value = strings[Number(raw)] ?? "";
      else if (type === "inlineStr") value = richText(m[2]);
      else if (type === "b") value = raw === "1" ? "TRUE" : "FALSE";
      else if (!type || type === "n") {
        const n = Number(raw);
        if (raw !== "" && Number.isFinite(n)) value = dates[Number(attr(m[1], "s"))] ? serialDate(n, date1904) : String(Number(n.toPrecision(15)));
      }
      row[col] = value.trim();
    }
    const cells = Array.from(row, (value) => value ?? "");
    while (cells.length && !cells[cells.length - 1]) cells.pop();
    if (cells.length) rows.push(cells);
  }
  return rows;
};

/** 시트마다 CSV. 시트가 둘 이상이면 시트 이름을 머리에 적는다. 숨긴 시트는 뺀다. */
export const xlsxText = (buffer) => {
  const zip = openZip(buffer);
  const book = zip.read("xl/workbook.xml");
  if (!book) throw new OfficeTextError("BROKEN");
  const strings = [...zip.read("xl/sharedStrings.xml").matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)].map((m) => richText(m[1] || ""));
  const dates = dateStyles(zip.read("xl/styles.xml"));
  const date1904 = /<(?:\w+:)?workbookPr\b[^>]*date1904="(?:1|true)"/.test(book);
  const targets = new Map(
    [...zip.read("xl/_rels/workbook.xml.rels").matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)].map((m) => [attr(m[1], "Id"), attr(m[1], "Target")])
  );
  const sheets = [...book.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)]
    .filter((m) => !/hidden/i.test(attr(m[1], "state")))
    .map((m) => {
      const target = targets.get(attr(m[1], "r:id")) || "";
      const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
      return { name: attr(m[1], "name"), rows: sheetRows(zip.read(path), { strings, dates, date1904 }) };
    })
    .filter((sheet) => sheet.rows.length);
  return sheets
    .map((sheet) => {
      const table = sheet.rows.map((row) => row.map(csvCell).join(",")).join("\n");
      return sheets.length > 1 ? `[${sheet.name}]\n${table}` : table;
    })
    .join("\n\n");
};

/* ── 한글 5.0(hwp) ─────────────────────────────────── */

const END = 0xfffffffa; // 이 값부터는 섹터 번호가 아니다(끝·빈칸 표시)
/** 복합 문서(CFB) 안의 흐름을 이름으로 읽는다. */
const openCfb = (buffer) => {
  if (buffer.length < 512 || buffer.readUInt32BE(0) !== 0xd0cf11e0) throw new OfficeTextError("BROKEN");
  const size = 1 << buffer.readUInt16LE(30);
  const miniSize = 1 << buffer.readUInt16LE(32);
  const cutoff = buffer.readUInt32LE(56);
  const sector = (n) => buffer.subarray((n + 1) * size, (n + 2) * size);
  const numbersIn = (buf) => Array.from({ length: Math.floor(buf.length / 4) }, (_, i) => buf.readUInt32LE(i * 4));
  const most = Math.ceil(buffer.length / size) + 1;
  const fatSectors = numbersIn(buffer.subarray(76, 512));
  for (let next = buffer.readUInt32LE(68), i = 0; next < END && i < most; i += 1) {
    const list = numbersIn(sector(next));
    next = list.pop() ?? END;
    fatSectors.push(...list);
  }
  const fat = fatSectors.filter((n) => n < END).slice(0, most).flatMap((n) => numbersIn(sector(n)));
  const chain = (start, table, readOne, limit) => {
    const parts = [];
    for (let n = start, i = 0; n < END && i < limit; n = table[n] ?? END, i += 1) parts.push(readOne(n));
    return Buffer.concat(parts);
  };
  const stream = (start) => chain(start, fat, sector, most);
  const directory = stream(buffer.readUInt32LE(48));
  const entries = [];
  for (let at = 0; at + 128 <= directory.length; at += 128) {
    const length = directory.readUInt16LE(at + 64);
    if (length < 2 || length > 64) continue;
    entries.push({
      name: directory.toString("utf16le", at, at + length - 2),
      type: directory[at + 66],
      start: directory.readUInt32LE(at + 116),
      size: directory.readUInt32LE(at + 120),
    });
  }
  const root = entries.find((entry) => entry.type === 5);
  const mini = root ? stream(root.start) : Buffer.alloc(0);
  const miniFat = numbersIn(stream(buffer.readUInt32LE(60)));
  return {
    names: entries.filter((entry) => entry.type === 2).map((entry) => entry.name),
    read(name) {
      const entry = entries.find((one) => one.type === 2 && one.name === name);
      if (!entry) return Buffer.alloc(0);
      const body =
        entry.size < cutoff
          ? chain(entry.start, miniFat, (n) => mini.subarray(n * miniSize, (n + 1) * miniSize), miniFat.length)
          : stream(entry.start);
      return body.subarray(0, entry.size);
    },
  };
};

const PARA_TEXT = 67;
const LIST_HEADER = 72;
const TABLE = 77;
/** 글 안의 조종 글자: 한 칸짜리(줄바꿈 등)와 여덟 칸짜리(표·그림 자리)가 있다. */
const ONE_WIDE = new Set([0, 10, 13, 24, 25, 26, 27, 28, 29, 30, 31]);
const paraText = (body) => {
  let out = "";
  for (let i = 0; i + 1 < body.length; i += 2) {
    const code = body.readUInt16LE(i);
    if (code >= 32) out += String.fromCharCode(code);
    else if (ONE_WIDE.has(code)) out += code === 10 ? "\n" : code === 13 ? "" : " ";
    else {
      if (code === 9) out += "\t";
      i += 14;
    }
  }
  return out;
};

/** 표의 칸은 LIST_HEADER 안의 줄·열 번호로 줄을 맞춘다(같은 줄이면 탭, 줄이 바뀌면 줄바꿈). */
const sectionText = (data) => {
  let out = "";
  let table = null; // { level, row }
  let at = 0;
  while (at + 4 <= data.length) {
    const head = data.readUInt32LE(at);
    at += 4;
    const tag = head & 0x3ff;
    const level = (head >>> 10) & 0x3ff;
    let size = head >>> 20;
    if (size === 0xfff) {
      if (at + 4 > data.length) break;
      size = data.readUInt32LE(at);
      at += 4;
    }
    const body = data.subarray(at, at + size);
    at += size;
    if (table && level < table.level) {
      out += "\n";
      table = null;
    }
    if (tag === TABLE) table = { level, row: -1 };
    else if (tag === LIST_HEADER && table && level === table.level && body.length >= 12) {
      const row = body.readUInt16LE(10);
      out = table.row === -1 ? out : `${withoutEndSpaces(out)}${row === table.row ? "\t" : "\n"}`;
      table.row = row;
    } else if (tag === PARA_TEXT) out += table ? `${paraText(body).replace(/\s+/g, " ")} ` : `${paraText(body)}\n`;
  }
  return out;
};

export const hwpText = (buffer) => {
  const file = openCfb(buffer);
  const header = file.read("FileHeader");
  if (header.length < 40 || !header.toString("latin1", 0, 32).startsWith("HWP Document File")) throw new OfficeTextError("BROKEN");
  const flags = header.readUInt32LE(36);
  if (flags & 0b110) throw new OfficeTextError("LOCKED"); // 암호·배포용 문서는 본문이 잠겨 있다
  return tidy(
    numbered(file.names, /^Section(\d+)$/)
      .map((name) => {
        const raw = file.read(name);
        try {
          return sectionText(flags & 1 ? zlib.inflateRawSync(raw, { maxOutputLength: ENTRY_MAX }) : raw);
        } catch (err) {
          throw new OfficeTextError(err?.code === "ERR_BUFFER_TOO_LARGE" ? "TOO_BIG" : "BROKEN");
        }
      })
      .join("\n")
  );
};

/** 글 파일의 글자. 엑셀이 저장한 한국어 CSV는 UTF-8이 아니라 CP949인 일이 많다. */
export const plainText = (buffer) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer).trim();
  } catch (_) {
    return new TextDecoder("euc-kr").decode(buffer).trim();
  }
};
