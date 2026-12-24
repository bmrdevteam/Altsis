/**
 * 문장 표(src/alter/core/sayings.js)에서 화면 사전의 say·read·think 갈래를 만든다(syncSayings.js와 그 시험이 함께 쓴다).
 * 사전의 다른 갈래는 건드리지 않는다. 이미 있는 키는 자리를 지키고(차이가 작게), 새 키는 제 갈래의 끝에 붙는다.
 */
import fs from "fs";
import path from "path";
import { SAYING_TABLE } from "../../src/alter/core/sayings.js";
import { SAYING_ROOTS, sayingDictionary } from "../../src/alter/core/sayingTable.js";

export const LOCALES = ["ko", "en"];
/** backend 폴더에서 본 사전 폴더(jest와 npm 스크립트는 backend에서 돈다). */
export const localesDirFrom = (backendDir) => path.resolve(backendDir, "../frontend/src/i18n/locales");
export const SYNC_HINT = "문장 표(backend/src/alter/core/saying*.js)와 화면 사전이 어긋났습니다. backend에서 `npm run sync-sayings`를 돌려 사전을 다시 만들고 함께 커밋하세요.";

const isBranch = (node) => Boolean(node) && typeof node === "object";

/** 열쇠 → 글(납작한 표)을 나무에 맞춘다: 표에 없는 잎은 빼고, 있는 잎은 제자리에서 글만 바꾸고, 새 잎은 끝에 붙인다. */
const fitTree = (old, flat, prefix) => {
  const out = {};
  for (const [name, child] of Object.entries(isBranch(old) ? old : {})) {
    const key = `${prefix}.${name}`;
    if (typeof flat[key] === "string") out[name] = flat[key];
    else if (isBranch(child)) {
      const sub = fitTree(child, flat, key);
      if (Object.keys(sub).length) out[name] = sub;
    }
  }
  for (const [key, text] of Object.entries(flat)) {
    if (!key.startsWith(`${prefix}.`)) continue;
    const names = key.slice(prefix.length + 1).split(".");
    let node = out;
    for (const name of names.slice(0, -1)) {
      if (typeof node[name] === "string") throw new Error(`화면 글 열쇠가 다른 열쇠의 갈래와 겹칩니다: ${key}`);
      node = node[name] ??= {};
    }
    const leaf = names[names.length - 1];
    if (isBranch(node[leaf])) throw new Error(`화면 글 열쇠가 다른 열쇠의 갈래와 겹칩니다: ${key}`);
    node[leaf] = text;
  }
  return out;
};

/** 지금 사전 글(JSON) → 문장 표를 반영한 사전 글. 표가 맡는 갈래만 바뀐다. */
export const syncedLocaleText = (text, locale, table = SAYING_TABLE) => {
  const tree = JSON.parse(text);
  const flat = sayingDictionary(table)[locale];
  for (const root of SAYING_ROOTS) tree[root] = fitTree(tree[root], flat, root);
  return `${JSON.stringify(tree, null, 2)}\n`;
};

/** 사전 파일마다 { locale, file, now, next }. now와 next가 같으면 맞는 것이다. */
export const sayingLocaleStates = (localesDir) =>
  LOCALES.map((locale) => {
    const file = path.join(localesDir, locale, "alter.json");
    const now = fs.readFileSync(file, "utf8");
    return { locale, file, now, next: syncedLocaleText(now, locale) };
  });
