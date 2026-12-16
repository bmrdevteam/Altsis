/**
 * 학사 검색에서 사용자가 따옴표로 준 글자를 코드가 센다(#1242 17라운드).
 *
 * 「'[Muse 시험]'이 들어간 양식」을 검색 모델이 SQL로 옮기면 괄호를 빼거나 한 표만 읽어, 관리자 양식 셋을 빠뜨리고
 * 괄호 없는 양식을 섞었다. 검색 결과가 12행인 턴에도 답이 「찾지 못했습니다」였다. 따옴표 글자는 사용자가 정한
 * 글자 그대로의 조건이므로 SQL에 맡기지 않는다: SQL이 읽은 표(양식이면 두 양식 표 모두)의 제목에서 그 글자가
 * 그대로 든 행을 세어 답이 지켜야 할 수(core/counts)로 낸다. 사실 줄은 제목을 담아, 답이 빠뜨리면 다시 쓰게 된다.
 */

import { quotedNames } from "../alter/core/quotedName.js";
import { particle } from "../alter/core/particle.js";
import { count } from "../alter/core/counts.js";

/** 한쪽을 읽으면 함께 세는 표. 「양식」은 보드 활동 양식과 관리자 양식 두 표에 나뉘어 있다. */
const SIBLINGS = { forms: ["admin_forms"], admin_forms: ["forms"] };
const LABELS = { forms: "보드 활동 양식", admin_forms: "관리자 양식" };
const TITLE_MAX = 8;

/**
 * @param {{ question: string, specs: object[], tables: string[], grade?: unknown, load: Function }} args
 *   load는 loadCatalogTables(specs, names, ctx). 걸러진 행이 아니라 표 전체를 다시 읽는다(SQL 조건과 무관하게 세려고).
 * @returns {Promise<object[]>} 답이 지킬 수(core/counts). 따옴표가 없거나 제목 칸이 있는 표가 아니면 [].
 */
export const quotedTitleFacts = async ({ question, specs = [], tables = [], grade, load }) => {
  const names = [...new Set(quotedNames(question))];
  if (!names.length || typeof load !== "function") return [];
  const hasTitle = (name) => specs.some((spec) => spec.name === name && (spec.columns || []).some((col) => col.name === "title"));
  const want = [...new Set(tables.flatMap((name) => [name, ...(SIBLINGS[name] || [])]))].filter(hasTitle);
  if (!want.length) return [];
  try {
    const loaded = (await load(specs, want, { grade })) || [];
    return names.flatMap((name) =>
      loaded.map((table) => {
        const needle = name.toLowerCase();
        const hits = (table.rows || []).filter((row) => String(row.title || "").toLowerCase().includes(needle));
        const titles = hits.slice(0, TITLE_MAX).map((row) => {
          const count = row.question_count === "" || row.question_count === undefined ? "" : ` 질문 ${row.question_count}개`;
          return `「${row.title}」${count}`;
        });
        const cut = table.truncated ? "(표가 잘려 더 있을 수 있음)" : "";
        return count({ what: `제목에 '${name}'${particle(name, "이/가")} 그대로 든 ${LABELS[table.name] || table.name}${cut}`, n: hits.length, unit: "개", names: titles, more: hits.length > titles.length });
      })
    );
  } catch {
    return [];
  }
};
