/**
 * 안 낸 학생을 반으로 나눈 명단. 이름만 주면 「반별로 나눠 줘」에 「반별로 나뉘어 있지 않다」고 답했다(2026-12-31 of-missing-subject).
 */
import { Registration } from "../../../models/index.js";

const NAMES_MOST = 60;
const NO_CLASS = "반 없음";
const idText = (value) => (value == null ? "" : String(value));

/** @returns {{ missingByClass?: Record<string, string[]> }} 학년·반이 적힌 학생이 하나도 없으면 빈 객체 */
export const missingByClass = async (academyId, board, ids, names) => {
  if (!ids.length || ids.length > NAMES_MOST) return {};
  const rows = await Registration(academyId)
    .find({ school: board.school, user: { $in: ids }, role: "student", isActivated: true, ...(board.season ? { season: board.season } : {}) })
    .sort({ _id: 1 })
    .select("user grade group")
    .lean();
  // 여러 학기에 등록했으면 가장 나중 학기의 반이다.
  const classOf = new Map((rows || []).map((row) => [idText(row.user), [row.grade, row.group].filter(Boolean).join(" ")]));
  if (![...classOf.values()].some(Boolean)) return {};
  const out = {};
  ids.map((id, i) => [classOf.get(idText(id)) || NO_CLASS, names[i]]).filter(([, name]) => name).forEach(([key, name]) => (out[key] ||= []).push(name));
  return { missingByClass: Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b, "ko", { numeric: true }))) };
};
