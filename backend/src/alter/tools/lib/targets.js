/**
 * 대상 하나 고르기 공통 층(2026-12-12 업무 흐름 스킬).
 *
 * "이름 바꾸기·복사·삭제"는 대상만 정확히 집으면 되는 일인데, 도구마다 고르는 규칙이 달라 다르게 실패했다
 * (#828 양식 이름 바꾸기가 본문 고치기로, #825 양식 하나 복사가 보드 복제로, #823 댓글 대신 글).
 * 새 도구는 이 함수 하나로 고른다: id → 지금 연 화면(가리키는 말이 있거나 이름이 없을 때) → 정확히 같은 이름 →
 * 이름이 들어간 것(titlesMatch: 줄여 부른 이름도) 순서. 여럿이면 후보와 id를, 없으면 고를 수 있는 이름을 돌려준다.
 * 모델은 후보를 보고 사용자에게 물은 뒤 id로 다시 부른다.
 */

import { particle, quoteWith } from "../../core/particle.js";
import { titlesMatch } from "./submissionStatus.js";

const ID_RE = /^[a-f0-9]{24}$/i;
const fold = (value) => String(value || "").replace(/[\s「」『』'"]+/g, "").toLowerCase();

/**
 * @template T
 * @param {T[]} rows 고를 수 있는(권한을 통과한) 대상
 * @param {string} query 사용자가 말한 이름, 또는 id
 * @param {{ what: string, nameOf: (row: T) => string, idOf: (row: T) => string, lineOf?: (row: T) => string,
 *   openId?: string, pointsAtOpen?: boolean, again?: string }} options
 *   what: "양식"처럼 대상을 이르는 말, openId: 지금 연 화면의 대상 id, pointsAtOpen: 말이 "이 ○○"처럼 연 것을 가리킴,
 *   again: 여럿일 때 다시 부를 방법(예: "manage_form target에 그 양식 id")
 * @returns {{ row: T } | { error: string, many?: boolean, missing?: boolean }}
 */
export const pickTarget = (rows, query, { what, nameOf, idOf, lineOf, openId = "", pointsAtOpen = false, again = "" }) => {
  const list = Array.isArray(rows) ? rows : [];
  const text = String(query || "").trim();
  const line = (row) => (lineOf ? lineOf(row) : `「${nameOf(row)}」`) + ` (id ${idOf(row)})`;
  if (ID_RE.test(text)) {
    const byId = list.find((row) => idOf(row) === text);
    return byId ? { row: byId } : { missing: true, error: `그 ${what}${particle(what, "을/를")} 찾지 못했거나 다룰 권한이 없습니다.` };
  }
  const open = openId ? list.find((row) => idOf(row) === String(openId)) : null;
  if (open && (pointsAtOpen || !text)) return { row: open };
  if (!text) {
    const near = list.slice(0, 8).map(line).join(", ");
    return { many: true, error: `어느 ${what}인지 사용자에게 물으세요${near ? `: ${near}` : ""}.` };
  }
  const exact = list.filter((row) => fold(nameOf(row)) === fold(text));
  const hits = exact.length ? exact : list.filter((row) => titlesMatch(nameOf(row), text));
  if (hits.length === 1) return { row: hits[0] };
  if (hits.length > 1 && open && hits.includes(open)) return { row: open };
  if (!hits.length) {
    const near = list.slice(0, 12).map((row) => `「${nameOf(row)}」`).join(", ");
    return {
      missing: true,
      error: `${quoteWith(text.slice(0, 40), "이/가")} 들어간 ${what}${particle(what, "이/가")} 없습니다.${near ? ` 다룰 수 있는 ${what}: ${near}.` : ""} 비슷한 다른 대상으로 바꾸지 말고 사용자에게 알리세요.`,
    };
  }
  return {
    many: true,
    error: `이름이 맞는 ${what}${particle(what, "이/가")} ${hits.length}개입니다. 사용자에게 어느 것인지 물은 뒤 ${again || "그 id로"} 다시 부르세요:\n${hits
      .slice(0, 8)
      .map((row) => `- ${line(row)}`)
      .join("\n")}`,
  };
};
