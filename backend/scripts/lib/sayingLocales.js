/**
 * 서버의 두 표에서 화면이 읽는 파일을 만든다(syncSayings.js와 그 시험이 함께 쓴다).
 * - 문장 표(src/alter/core/sayings.js) → 화면 사전(alter.json)의 say·read·think 갈래
 * - 낱말 표(src/alter/core/panelWords.js) → 사전의 고정 이름 갈래(confirm.label 등)와 화면의 대응표(alterUi/serverWords.json)
 * 다른 갈래·묶음은 건드리지 않는다. 이미 있는 키는 자리를 지키고(차이가 작게), 새 키는 제 갈래의 끝에 붙는다.
 */
import fs from "fs";
import path from "path";
import { ACTIVITY_GROUPS, ACTIVITY_MUST, DRAFT_SHAPES } from "../../src/alter/core/draftShapes.js";
import { BASIS_KINDS } from "../../src/alter/core/draftBasis.js";
import { PANEL_WORD_ROOTS, PANEL_WORDS } from "../../src/alter/core/panelWords.js";
import { SAYING_TABLE } from "../../src/alter/core/sayings.js";
import { SAYING_ROOTS, sayingDictionary } from "../../src/alter/core/sayingTable.js";

export const LOCALES = ["ko", "en"];
export const SYNC_HINT = "문장 표·낱말 표(backend/src/alter/core/saying*.js·panelWords.js)와 화면 파일이 어긋났습니다. backend에서 `npm run sync-sayings`를 돌려 다시 만들고 함께 커밋하세요.";

const isBranch = (node) => Boolean(node) && typeof node === "object";
const getAt = (tree, route) => route.split(".").reduce((node, name) => node?.[name], tree);
const setAt = (tree, route, value) => {
  const names = route.split(".");
  const parent = names.slice(0, -1).reduce((node, name) => (node[name] ??= {}), tree);
  parent[names[names.length - 1]] = value;
};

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

/** 낱말 표의 꼴을 보고(글자가 겹치면 화면이 가를 수 없다) 묶음마다 [사전 키, { ko, en }] 목록을 준다. */
const wordGroups = (words) =>
  Object.entries(words).map(([group, rows]) => {
    if (!PANEL_WORD_ROOTS[group]) throw new Error(`사전 갈래를 모르는 낱말 묶음입니다: ${group}`);
    const seen = new Set();
    for (const [key, one] of Object.entries(rows)) {
      if (typeof one?.ko !== "string" || typeof one?.en !== "string" || !one.ko) throw new Error(`ko·en 글이 모두 있어야 합니다: ${group}.${key}`);
      if (seen.has(one.ko)) throw new Error(`같은 글이 한 묶음에 두 번 있습니다: ${group} 「${one.ko}」`);
      seen.add(one.ko);
    }
    return [group, Object.entries(rows)];
  });

/** 지금 사전 글(JSON) → 두 표를 반영한 사전 글. 표가 맡는 갈래만 바뀐다. */
export const syncedLocaleText = (text, locale, table = SAYING_TABLE, words = PANEL_WORDS) => {
  const tree = JSON.parse(text);
  const flat = { ...sayingDictionary(table)[locale] };
  for (const [group, rows] of wordGroups(words)) for (const [key, one] of rows) flat[`${PANEL_WORD_ROOTS[group]}.${key}`] = one[locale];
  for (const root of [...SAYING_ROOTS, ...Object.keys(words).map((group) => PANEL_WORD_ROOTS[group])]) setAt(tree, root, fitTree(getAt(tree, root), flat, root));
  return `${JSON.stringify(tree, null, 2)}\n`;
};

/** 설정 카드가 고르게 할 형태의 목록(core/draftShapes.js). 이름마다 낱말 표에 영어가 있어야 한다. */
const shapeLists = ({ setupWord }) => {
  const known = new Set(Object.values(setupWord).map(({ ko }) => ko));
  const word = (name) => {
    if (!known.has(name)) throw new Error(`형태의 이름이 낱말 표(setupWord)에 없습니다: ${name}`);
    return name;
  };
  Object.values(BASIS_KINDS).forEach(({ name }) => word(name));
  return Object.fromEntries(
    Object.entries({ ...DRAFT_SHAPES, must: ACTIVITY_MUST }).map(([kind, list]) => [kind, list.map(({ id, name, group, type }) => ({ id, name: word(name), ...(type && { type }), ...(group && { group: word(ACTIVITY_GROUPS[group]) }) }))]),
  );
};

/** 지금 대응표 글(JSON) → 낱말 표를 반영한 대응표 글(서버 글 → 사전 키). 표가 맡는 묶음만 바뀐다. */
export const syncedWordsText = (text, words = PANEL_WORDS) => {
  const tree = JSON.parse(text);
  for (const [group, rows] of wordGroups(words)) {
    const keyOf = new Map(rows.map(([key, one]) => [one.ko, key]));
    const next = {};
    for (const name of Object.keys(isBranch(tree[group]) ? tree[group] : {})) if (keyOf.has(name)) next[name] = keyOf.get(name);
    for (const [name, key] of keyOf) next[name] = key;
    tree[group] = next;
  }
  if (words.setupWord) tree.shapes = shapeLists(words);
  // 목록 안의 작은 묶음(setupCount)은 한 줄로 적는다(손으로 쓴 꼴 그대로).
  const inline = (value) => {
    if (Array.isArray(value)) return value.map((one) => (isBranch(one) ? `\u0000${JSON.stringify(one)}` : one));
    return isBranch(value) ? Object.fromEntries(Object.entries(value).map(([name, one]) => [name, inline(one)])) : value;
  };
  const body = JSON.stringify(Object.fromEntries(Object.entries(tree).map(([name, value]) => [name, inline(value)])), null, 2);
  return `${body.replace(/"\\u0000((?:[^"\\]|\\.)*)"/g, (_, json) => JSON.stringify(JSON.parse(JSON.parse(`"${json}"`))).replace(/^\{/, "{ ").replace(/\}$/, " }").replace(/":/g, '": ').replace(/,"/g, ', "'))}\n`;
};

/** 만드는 파일마다 { name, file, now, next }. now와 next가 같으면 맞는 것이다. backendDir: backend 폴더(jest와 npm 스크립트가 도는 곳). */
export const syncStates = (backendDir) => {
  const front = path.resolve(backendDir, "../frontend/src");
  const state = (name, file, make) => {
    const now = fs.readFileSync(file, "utf8");
    return { name, file, now, next: make(now) };
  };
  return [
    ...LOCALES.map((locale) => state(locale, path.join(front, "i18n/locales", locale, "alter.json"), (now) => syncedLocaleText(now, locale))),
    state("words", path.join(front, "layout/navbar/alterUi/serverWords.json"), (now) => syncedWordsText(now)),
  ];
};
