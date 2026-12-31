/**
 * 안내 문서에 이 학교의 기록 항목 이름을 붙인다.
 *
 * 「기록」 메뉴의 항목은 학교가 만든다. 안내는 「상담 기록」 같은 이름을 예로 들 뿐인데, 그 항목이 없는 학교에서도
 * 「기록 › 상담 기록」을 누르라고 답했다(2026-12-31 피클 115묶음). 메뉴와 같은 권한 판정으로 이 사람에게 보이는 이름만 준다.
 */
import { archiveTeacherViewPath } from "./archiveAuthority.js";
import { managerCanUseArchive, parentCanViewArchive, studentCanViewArchive } from "../utils/archiveAccessLevels.js";

const RECORD_GUIDE = "user-guide/archive.md";
const SHOWN = 40;

const canSee = (item, { role, manager }) => {
  if (role === "student") return studentCanViewArchive(item);
  if (role === "parent") return parentCanViewArchive(item);
  return Boolean(archiveTeacherViewPath(item)) || Boolean(manager && managerCanUseArchive(item));
};

/** @returns {string} 붙일 글. 학교의 항목을 읽지 못했으면 "" */
export const recordItemsNote = ({ school, registration, manager = false } = {}) => {
  if (!Array.isArray(school?.formArchive)) return "";
  const labels = school.formArchive.filter((item) => item?.label && canSee(item, { role: registration?.role, manager })).map((item) => String(item.label).slice(0, 60));
  const names = labels.length ? labels.slice(0, SHOWN).map((label) => `「${label}」`).join(", ") : "없음";
  return `이 학교의 「기록」 메뉴에서 이 사람에게 보이는 항목: ${names}. 아래 글에 나오는 항목 이름은 예입니다. 물은 항목이 이 목록에 없으면 이 메뉴에 그 이름의 항목이 보이지 않는다고 먼저 말하고, 있는 항목 가운데 가까운 것을 알려 주세요. 새 항목은 학교 관리자가 만듭니다.`;
};

const UNSAFE = ["/", "\\", "?", "#", "%"];
const squash = (text) => String(text || "").replace(/\s+/g, "");
/** 물은 말이 이름을 부른, 이 사람에게 보이는 항목의 이름. 여럿이면 가장 긴 것. 「봉사활동실적 화면 열어 줘」에 첫 항목(종합의견)이 열렸다(116묶음). */
export const namedRecordItem = ({ school, registration, manager = false, message = "" } = {}) => {
  const said = squash(message);
  return (Array.isArray(school?.formArchive) ? school.formArchive : [])
    .filter((item) => squash(item?.label) && canSee(item, { role: registration?.role, manager }) && said.includes(squash(item.label)) && !UNSAFE.some((mark) => item.label.includes(mark)))
    .map((item) => String(item.label))
    .sort((a, b) => b.length - a.length)[0] || "";
};

/** 기록 안내가 있으면 그 글 앞에 붙인다. 다른 안내는 그대로 */
export const withRecordItems = (hits, who) => {
  const at = (hits || []).findIndex((hit) => hit?.key === RECORD_GUIDE);
  const note = at < 0 ? "" : recordItemsNote(who);
  return note ? hits.map((hit, order) => (order === at ? { ...hit, content: `${note}\n\n${hit.content}` } : hit)) : hits;
};
