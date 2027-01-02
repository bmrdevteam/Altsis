/**
 * 활동의 「사람」 질문에서 학생을 찾는다(이름, 학년, 반).
 * 누가 답하는지는 보드와 활동의 설정이 정하고, 여기는 답하는 사람에게 학교의 학생을 보인다 — 사람 찾기(chatPeople.js)와 같은 범위다.
 * 학부모 전용 계정은 사람 찾기와 같이 학교 명단을 읽지 않는다: 자기 자녀, 그리고 명단을 열어 둔 보드의 학생 멤버만 보인다.
 */
import { Registration, User } from "../models/index.js";
import { getBoardMembers } from "./boards.js";
import { isParentAccount } from "./parentAccess.js";

const FOUND_LIMIT = 30;
/** 한 학생이 열린 학기마다 한 줄이라 그만큼 더 읽고 줄인다 */
const TERMS = 3;
const ROW = "user userId userName grade group";
const idText = (value) => String(value?._id ?? value ?? "");
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 학기가 여럿 열려 있으면 늦은 학기의 학년과 반. 한 학생은 한 번만 */
const latestOnly = (rows) => {
  const seen = new Set();
  return rows.filter((row) => !seen.has(idText(row.user)) && seen.add(idText(row.user)));
};

/** 찾은 말. 이름이나 아이디의 일부 */
const textQuery = (q) => {
  const text = typeof q === "string" ? q.trim() : "";
  if (!text) return null;
  const match = { $regex: escapeRegex(text), $options: "i" };
  return { $or: [{ userName: match }, { userId: match }] };
};

/** 학부모 전용 계정이 더 볼 수 있는 학생. 명단을 열지 않은 보드면 없다 */
const openMembers = async (academyId, board) =>
  board.parentsSeeMembers === true ? (await getBoardMembers(academyId, board)).map((one) => one.user) : [];

/** 비활성 계정을 빼고, 화면이 쓰는 칸만 */
const shownTo = async (academyId, rows) => {
  const active = await User(academyId).find({ _id: { $in: rows.map((row) => row.user) }, isActive: { $ne: false } }).select("_id").lean();
  const ids = new Set(active.map(idText));
  return rows.filter((row) => ids.has(idText(row.user))).map(({ user, userId, userName, grade = "", group = "" }) => ({ user, userId, userName, grade, group }));
};

/**
 * @param {{ academyId: string, board: object, user: object, q?: unknown }} input board는 읽을 권한을 이미 확인한 보드
 * @returns {Promise<{ students: object[], mine: object[] }>} students: 찾은 학생(찾는 말이 없으면 빈 목록),
 *   mine: 내 학생 — 담임을 맡은 학생(교직원), 자녀(학부모), 자기(학생)
 */
export const findActivityStudents = async ({ academyId, board, user, q }) => {
  const read = (query, limit = 0) =>
    Registration(academyId)
      .find({ school: board.school, role: "student", isActivated: true, ...query })
      .select(ROW)
      .sort({ "period.start": -1, grade: 1, group: 1, userName: 1 })
      .limit(limit)
      .lean();

  const own = latestOnly(await read({ $or: [{ user: user._id }, { teacher: user._id }, { subTeacher: user._id }, { "parents.user": user._id }] }));
  const text = textQuery(q);
  if (!text) return { students: [], mine: await shownTo(academyId, own) };

  const scope = isParentAccount(user) ? { user: { $in: [...own.map((row) => row.user), ...(await openMembers(academyId, board))] } } : {};
  const found = latestOnly(await read({ ...scope, ...text }, FOUND_LIMIT * TERMS)).slice(0, FOUND_LIMIT);
  return { students: await shownTo(academyId, found), mine: [] };
};
