/**
 * 기록 CSV 가져오기(#2614). 「CSV 다운로드」로 받은 파일을 다시 올리면 같은 응답이 되게 한다.
 * - 줄마다 { data: {항목 라벨: 값}, respondentId, submittedAt } 을 받는다(예전 모양 {라벨: 값}도 받는다).
 * - 응답자는 아이디로 이 학원의 사용자를 찾아 잇고, 못 찾으면 비워 두고 알린다.
 * - 제출일은 읽을 수 있으면 그대로, 아니면 올린 시각. 시간대 없는 벽시계 글이라 학교 시간대로 읽는다
 *   (저장하지 않은 학원은 서울 — 서울로 도는 운영 서버가 현지 시각으로 읽던 것과 같은 순간이다).
 */
import { coerceFieldValueFromCsv } from "../utils/timetableSlots.js";
import { wallPartsToUtc } from "../utils/schoolTime.js";

/** 제출일 글(「2026-12-20 09:30」) → 순간. 읽지 못하면 null. 넘치는 달·날·시는 Date처럼 넘겨 센다. */
export const readCsvDate = (text, zone) => {
  const m = String(text || "").match(/(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})(?:\D+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const d = wallPartsToUtc({ year: Number(m[1]), month: Number(m[2]), day: Number(m[3]), hour: Number(m[4] || 0), minute: Number(m[5] || 0) }, zone);
  return Number.isNaN(d.getTime()) ? null : d;
};

/**
 * @param {object} form AltForm
 * @param {Array} rows 화면이 읽은 줄
 * @param {(ids: string[]) => Promise<Array<{_id, userId, userName}>>} findUsers
 * @returns {Promise<{ docs: object[], unmatched: string[] }>}
 */
export const sheetCsvDocs = async (form, rows, findUsers, { zone } = {}) => {
  const byLabel = new Map((form.fields || []).map((f) => [f.label, f]));
  const ids = [...new Set(rows.map((r) => String(r?.respondentId || "").trim()).filter(Boolean))];
  const users = new Map((ids.length ? await findUsers(ids) : []).map((u) => [u.userId, u]));
  const unmatched = [];
  const now = new Date();
  const docs = rows.map((row) => {
    const cells = row?.data && typeof row.data === "object" ? row.data : row || {};
    const data = {};
    for (const [label, value] of Object.entries(cells)) {
      const field = byLabel.get(label);
      if (field) data[String(field._id)] = coerceFieldValueFromCsv(value, field, zone);
    }
    const id = String(row?.respondentId || "").trim();
    const user = id ? users.get(id) : null;
    if (id && !user) unmatched.push(id);
    const submittedAt = readCsvDate(row?.submittedAt, zone) || now;
    return {
      sheet: form.sheet, form: form._id, board: form.board, data, _submittedAt: submittedAt, _updatedAt: now, isDraft: false,
      ...(user ? { _respondent: user._id, _respondentId: user.userId, _respondentName: user.userName } : {}),
    };
  });
  return { docs, unmatched: [...new Set(unmatched)] };
};
