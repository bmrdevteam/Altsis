/**
 * 1:1 메시지 받는 사람 찾기. 이번 학기에 등록된 사람 중 본인과 학부모 전용 계정을 뺀 사람만.
 * 학부모 전용 계정은 1:1 메시지를 쓰지 않는다. 채팅 화면의 사람 찾기(services/chatPeople.js)와 같은 판정이다.
 * 이름이나 아이디가 정확히 같으면 그 사람, 아니면 이름 일부가 맞는 사람을 후보로 돌려준다.
 */

import { Registration, User } from "../../../models/index.js";
import { findParentAccountIds } from "../../../services/parentAccounts.js";
import { CANDIDATE_LIST_LIMIT } from "./candidates.js";
import { clip } from "./compact.js";

// 후보를 다 보여야 고를 수 있다(#796). 많으면 버튼 대신 이름을 적어 달라고 묻는다(lib/candidates.js).
const CANDIDATE_LIMIT = CANDIDATE_LIST_LIMIT;

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const PERSON_FIELDS = "_id userId userName profile isParent auth schools";

/** 계정과, 그 가운데 1:1 메시지를 쓰지 않는 사람(학부모 전용 계정)의 user._id 문자열. */
const loadPeople = async (academyId, userIds) => {
  const users = await User(academyId).find({ _id: { $in: userIds } }).select(PERSON_FIELDS).lean();
  return { users, parents: await findParentAccountIds(academyId, users) };
};

const roleLabel = (role) => (role === "teacher" ? "교사" : role === "student" ? "학생" : "");

const gradeLabel = (grade) => {
  const text = String(grade || "").trim();
  if (!text) return "";
  return text.endsWith("학년") ? text : `${text}학년`;
};

/** 다른 언어 화면에 싣는 사람 값: 이름과 아이디(역할·학년 낱말 「학생 2학년」은 한국어라 싣지 않는다). */
export const recipientParam = (row) => `${row?.userName || ""}${row?.userId ? ` (${row.userId})` : ""}`;

export const describeRecipient = (row) =>
  [row.userName, `(${row.userId})`, roleLabel(row.role), gradeLabel(row.grade)]
    .filter(Boolean)
    .join(" ");

/** 말에 맞는 줄에서 한 사람을 고른다. 이름이나 아이디가 똑같은 사람이 먼저고, 여럿이면 후보를 돌려준다. */
export const pickPerson = (rows, text) => {
  const exact = rows.filter((row) => row.userId === text || row.userName === text);
  if (exact.length === 1) return { match: exact[0], candidates: [] };
  const pool = exact.length ? exact : rows;
  if (pool.length === 1) return { match: pool[0], candidates: [] };
  return {
    candidates: pool.slice(0, CANDIDATE_LIMIT).map((row) => ({ userId: row.userId, label: clip(describeRecipient(row), 60) })),
    more: pool.length > CANDIDATE_LIMIT,
  };
};

/**
 * @param {{ academyId: string, seasonId: string, senderId: object, query: string }} input
 * @returns {Promise<{ match?: object, candidates: object[], parent?: boolean }>} parent: 이름이 똑같은 사람이 학부모 전용 계정뿐이다
 */
export const findRecipient = async ({ academyId, seasonId, senderId, query }) => {
  const text = String(query || "").trim().slice(0, 40);
  if (!text || !seasonId) return { candidates: [] };
  const rows = await Registration(academyId)
    .find({
      season: seasonId,
      user: { $ne: senderId },
      $or: [{ userId: text }, { userName: { $regex: escapeRegex(text), $options: "i" } }],
    })
    .select("user userId userName role grade")
    .sort({ userName: 1, _id: 1 })
    .lean();
  const { parents } = await loadPeople(academyId, rows.map((row) => row.user));
  const open = rows.filter((row) => !parents.has(String(row.user)));
  const parent = !open.length && rows.some((row) => row.userId === text || row.userName === text);
  return { ...pickPerson(open, text), ...(parent ? { parent } : {}) };
};

const NAME_MIN = 2;
const NAME_MAX = 20;
const WORDS = 40;
/** 낱말의 앞부분마다. 「홍길동01에게」의 이름을 조사를 몰라도 찾는다. */
const headsOf = (word) => Array.from({ length: Math.max(0, Math.min(word.length, NAME_MAX) - NAME_MIN + 1) }, (_, i) => word.slice(0, NAME_MIN + i));

/**
 * 말에 이름이나 아이디가 그대로 나온 이번 학기 사람. 낱말마다 가장 길게 맞는 이름만 본다(「김민수에게」에서 「김민」을 찾지 않는다).
 * @returns {Promise<{ people: string[], parents: string[] }>} parents: 그 이름이 학부모 전용 계정뿐이라 1:1 메시지를 받을 수 없는 사람
 */
export const findNamed = async ({ academyId, seasonId, senderId, text }) => {
  const words = [...new Set(String(text || "").split(/[\s,·]+/))].slice(0, WORDS).map(headsOf);
  const heads = words.flat();
  if (!seasonId || !heads.length) return { people: [], parents: [] };
  const rows = await Registration(academyId)
    .find({ season: seasonId, user: { $ne: senderId }, $or: [{ userName: { $in: heads } }, { userId: { $in: heads } }] })
    .select("user userId userName")
    .lean();
  const { parents } = await loadPeople(academyId, rows.map((row) => row.user));
  const out = { people: new Set(), parents: new Set() };
  for (const word of words) {
    const name = word.reverse().find((head) => rows.some((row) => row.userName === head || row.userId === head));
    if (!name) continue;
    const open = rows.some((row) => (row.userName === name || row.userId === name) && !parents.has(String(row.user)));
    out[open ? "people" : "parents"].add(name);
  }
  return { people: [...out.people], parents: [...out.parents] };
};

/** 확인 카드를 누를 때: 카드의 그 사람이 아직 이번 학기에 등록되어 있는가. */
export const reloadRecipient = async ({ academyId, seasonId, senderId, userObjectId }) => {
  if (!userObjectId || String(userObjectId) === String(senderId)) return null;
  const registration = await Registration(academyId)
    .findOne({ season: seasonId, user: userObjectId })
    .select("user")
    .lean();
  if (!registration) return null;
  const { users, parents } = await loadPeople(academyId, [registration.user]);
  return users.find((user) => !parents.has(String(user._id))) || null;
};
