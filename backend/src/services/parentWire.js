/**
 * 학부모 전용 계정과 주고받는 보드·채팅 자료에서 남의 로그인 아이디를 가린다.
 *
 * 나갈 때: 사람을 적은 칸의 아이디를 그 사람의 번호(사용자 _id)로 바꾼다. 내 것은 그대로 둔다(화면이 「나」를 아이디로 찾는다).
 * 들어올 때: 학부모 화면이 고른 사람(회람·결재·읽을 사람)은 그 번호로 오므로, 저장하기 전에 원래 아이디로 되돌린다.
 * 누구를 명단에서 뺄지는 보드를 아는 쪽(services/parentRoster.js)이 정한다. 거는 곳은 middleware/parentGuard.js 하나다.
 */
import { User } from "../models/index.js";

/** 사람이 실리는 영역. 자녀의 등록·기록·문서는 자녀 아이디로 찾으므로 건드리지 않는다. */
const SECTIONS = new Set([
  "boards",
  "posts",
  "comments",
  "survey-responses",
  "alt-forms",
  "alt-sheet-rows",
  "quiz-exams",
  "chats",
]);

/** [사람 번호 칸, 아이디 칸] */
const PAIRS = [
  ["user", "userId"],
  ["creator", "creatorId"],
  ["author", "authorId"],
  ["sender", "senderId"],
  ["_respondent", "_respondentId"],
  ["_respondent", "respondentId"],
  // 할 일 목록의 현재 승인자. 번호 칸이 없어 늘 빈칸이 된다(이름은 따로 온다)
  ["currentApprover", "currentApproverId"],
];
/** 번호 칸 없이 아이디만 적는 칸. 같은 자료 안의 사람과 맞춘다. */
const LONE_ID = "currentApproverUserId";
const OBJECT_ID = /^[0-9a-f]{24}$/i;

export const carriesPeople = (path) => SECTIONS.has(String(path || "").split("/")[1] || "");

const idText = (value) => String(value?._id ?? value ?? "");

/** 자료 안의 객체를 모두 들른다(JSON 모양만). */
const eachRecord = (root, visit) => {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (!Array.isArray(node)) visit(node);
    stack.push(...Object.values(node));
  }
};

const pairsOf = (record) => {
  const pairs = PAIRS.filter(([, idKey]) => typeof record[idKey] === "string" && record[idKey]);
  // { _id, userId, userName } 모양(사용자 문서를 그대로 실은 것)
  if (record.user === undefined && typeof record.userId === "string" && OBJECT_ID.test(idText(record._id))) {
    return [...pairs.filter(([key]) => key !== "user"), ["_id", "userId"]];
  }
  return pairs;
};

/**
 * 보낼 자료에서 남의 아이디를 가린 사본.
 * @param {object} body
 * @param {{ _id: unknown, userId: string }} me
 */
export const hideLoginIds = (body, me) => {
  const copy = JSON.parse(JSON.stringify(body));
  const handles = new Map();
  eachRecord(copy, (record) => {
    for (const [key, idKey] of pairsOf(record)) {
      if (record[idKey] === me.userId) continue;
      const handle = idText(record[key]);
      if (OBJECT_ID.test(handle)) handles.set(record[idKey], handle);
      record[idKey] = OBJECT_ID.test(handle) ? handle : "";
    }
  });
  eachRecord(copy, (record) => {
    const lone = record[LONE_ID];
    if (typeof lone === "string" && lone && lone !== me.userId) record[LONE_ID] = handles.get(lone) ?? "";
  });
  return copy;
};

/** 받은 본문에서 번호로 온 아이디를 원래 아이디로 되돌린다(본문을 고친다). */
export const restoreLoginIds = async (academyId, body) => {
  if (!body || typeof body !== "object") return;
  const found = [];
  eachRecord(body, (record) => {
    for (const [key, idKey] of pairsOf(record)) {
      if (OBJECT_ID.test(record[idKey]) && record[idKey] === idText(record[key])) found.push([record, idKey]);
    }
    if (OBJECT_ID.test(record[LONE_ID])) found.push([record, LONE_ID]);
  });
  if (!found.length) return;
  const ids = [...new Set(found.map(([record, idKey]) => record[idKey]))];
  const people = await User(academyId).find({ _id: { $in: ids } }).select("userId").lean();
  const loginIds = new Map(people.map((one) => [String(one._id), one.userId]));
  for (const [record, idKey] of found) record[idKey] = loginIds.get(record[idKey].toLowerCase()) ?? record[idKey];
};
