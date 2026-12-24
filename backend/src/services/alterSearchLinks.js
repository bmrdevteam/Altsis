/**
 * 검색 결과 행이 화면 하나(보드·관리자 양식)를 가리키면 그 화면 바로가기를 붙인다(#1189).
 * 답에 넣는 링크는 도구가 준 것만 남기므로(core/text.js stripUnmatchedLinks), 바로가기가 없으면
 * 모델은 보드 주소를 물어도 줄 수 없어 "보안 정책상 안내할 수 없다"고 지어내 거절했다.
 * 보드 id는 화면 주소에 그대로 보이는 값이라 숨길 까닭이 없다.
 *
 * 붙이는 때: SQL이 읽은 표 가운데 화면이 있는 표가 하나뿐이고, 결과에 id 열이 있을 때만(다른 표의 id를 섞지 않게).
 * search_school_data가 검색 결과 초안(draft: sql·columns·rows)으로 부른다.
 */

import { openTitle, say } from "../alter/core/say.js";
import { extractReferencedTables } from "./alterSearchSql.js";

const PAGES = {
  boards: { path: (id) => `/boards/${id}`, label: ["name"] },
  admin_forms: { path: (id) => `/admin/forms/${id}`, label: ["title"] },
};

const MAX_LINKS = 5;
const OBJECT_ID = /^[0-9a-f]{24}$/i;

const cell = (row, column) => (row && typeof row === "object" ? row[column] : undefined);

/** @returns {{ kind: "page", title: string, path: string }[]} */
export const searchResultLinks = ({ sql = "", tables, columns = [], rows = [] } = {}) => {
  const read = Array.isArray(tables) ? tables : extractReferencedTables(String(sql || ""), Object.keys(PAGES));
  const linkable = [...new Set(read)].filter((name) => PAGES[name]);
  const keys = (Array.isArray(columns) ? columns : []).map((column) => (typeof column === "string" ? column : column?.key));
  if (linkable.length !== 1 || !keys.includes("id")) return [];
  const page = PAGES[linkable[0]];
  const labelColumn = page.label.find((name) => keys.includes(name));
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = String(cell(row, "id") ?? "").trim();
    if (!OBJECT_ID.test(id)) continue;
    const label = String((labelColumn && cell(row, labelColumn)) || "").trim().slice(0, 30);
    out.push({ kind: "page", title: label ? openTitle(label) : say("say.link.openPlain").text, path: page.path(id) });
    if (out.length >= MAX_LINKS) break;
  }
  return out;
};

