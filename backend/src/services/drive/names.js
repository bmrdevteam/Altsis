/**
 * 자료 이름의 규칙. DB를 부르지 않는 순수 함수만 둔다.
 * 같은 폴더에서 같은 이름인지는 nameKey로 본다: 맥이 보내는 풀어 쓴 한글(NFD)과 대소문자를 같은 이름으로 본다.
 */
import { DRIVE_LIMITS, DriveError } from "./limits.js";

/** 이름에 쓸 수 없는 글자: 경로 구분자와 제어 문자, 글 방향을 뒤집어 확장자를 숨기는 문자. */
// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[\u0000-\u001f\u007f/\\\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** 열면 바로 실행되는 파일. 받지 않는다. */
const EXECUTABLE = new Set([
  "exe", "com", "bat", "cmd", "msi", "msp", "scr", "pif", "cpl", "dll", "sys", "lnk", "hta", "reg",
  "vbs", "vbe", "jse", "wsf", "wsh", "ps1", "psm1", "app", "dmg", "pkg", "deb", "rpm", "apk", "jar",
]);

const tidy = (name) => String(name ?? "").normalize("NFC").replace(FORBIDDEN, "").replace(/\s+/g, " ").trim();

export const nameKeyOf = (name) => tidy(name).toLowerCase();

/** 소문자 확장자. 「.gitignore」처럼 점으로 시작하는 이름과 확장자가 아닌 긴 글은 확장자가 없는 것으로 본다. */
export const extensionOf = (name) => {
  const match = /^.+\.([A-Za-z0-9]{1,10})$/.exec(String(name ?? ""));
  return match ? match[1].toLowerCase() : "";
};

/** 끝의 점과 빈칸은 윈도우가 저장할 때 떼어 내므로(「a.exe.」 → 「a.exe」) 없는 것으로 본다. */
export const isExecutable = (name) => EXECUTABLE.has(extensionOf(String(name ?? "").replace(/[.\s]+$/, "")));

/** 이름을 확장자 앞과 뒤로 나눈다. 폴더는 통째로 앞이다. */
const split = (name, isFolder) => {
  const ext = isFolder ? "" : extensionOf(name);
  return ext ? { stem: name.slice(0, -(ext.length + 1)), tail: name.slice(-(ext.length + 1)) } : { stem: name, tail: "" };
};

/** 한도 안으로 줄인다. 확장자와 뒤에 붙일 글은 남긴다. */
const fit = (stem, tail) => `${[...stem].slice(0, DRIVE_LIMITS.nameLength - [...tail].length).join("").trimEnd()}${tail}`;

/**
 * 저장할 이름으로 다듬는다. 긴 이름은 확장자를 남기고 자른다.
 * @throws {DriveError} 남는 글자가 없거나 점뿐이면
 */
export const cleanName = (name, { isFolder = false } = {}) => {
  const text = tidy(name);
  if (!text || /^\.+$/.test(text)) throw new DriveError(400, "DRIVE_NAME_INVALID");
  const { stem, tail } = split(text, isFolder);
  return fit(stem, tail);
};

/** 파일의 이름을 바꿀 때: 확장자는 그대로 둔다(사용자가 지웠으면 다시 붙인다). */
export const renamed = (name, { isFolder, ext }) => {
  const text = cleanName(name, { isFolder });
  if (isFolder || !ext || extensionOf(text) === ext) return text;
  return fit(text, `.${ext}`);
};

/**
 * 비어 있는 이름. 이미 있으면 「이름 (2).확장자」부터 붙여 본다.
 * @param {string} name 다듬은 이름
 * @param {Set<string>} taken 그 폴더의 nameKey
 */
export const freeName = (name, taken, isFolder = false) => {
  if (!taken.has(nameKeyOf(name))) return name;
  const { stem, tail } = split(name, isFolder);
  const base = stem.replace(/ \(\d{1,4}\)$/, "") || stem;
  for (let n = 2; ; n += 1) {
    const next = fit(base, ` (${n})${tail}`);
    if (!taken.has(nameKeyOf(next))) return next;
  }
};
