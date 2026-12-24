/**
 * manage_board 확인 카드 요약(표가 없는 카드: 복제·사람 넣고 빼기, 표가 있는 만들기)의 「종류와 값」(다른 언어 화면용).
 * 한국어 글은 도구가 지금까지와 같은 글자로 만들어 넘기고, 여기는 옆에 싣는 조각 목록만 붙인다(core/say.js sayParts).
 * 사람 이름은 사용자 글이라 값 그대로 싣고, 역할·학년 덧말(「학생 2학년」) 대신 아이디를 붙인다(낱말이 섞이지 않게).
 */
import { listParam, sayParts } from "../../core/say.js";
import { recipientParam } from "./directRecipients.js";

const HEAD = { addMembers: "boardAddMembers", removeMembers: "boardRemoveMembers", addWriters: "boardAddWriters", removeWriters: "boardRemoveWriters" };
const TAIL = { removeMembers: "say.note.boardRemoveKeeps", removeWriters: "say.note.boardWriterStays" };

/** 사람 넣고 빼기 요약. notify: 구성원 넣기일 때 초대 알림이 가는지(그 밖은 undefined). */
export const peopleSummarySaid = (text, { action, board, rows, people, notify }) =>
  sayParts(text, [
    [`say.summary.${HEAD[action]}`, { board, n: rows.length, names: listParam(rows.slice(0, 8).map(recipientParam), rows.length) }],
    people.course && ["say.part.fromCourse", { course: String(people.course.classTitle || "") }],
    people.group && ["say.part.fromGroup", { group: String(people.group) }],
    notify !== undefined && [notify ? "say.note.boardInviteNotifies" : "say.note.boardInviteOff"],
    TAIL[action] && [TAIL[action]],
    people.skipped.length && ["say.note.alreadyInSkipped", { names: listParam(people.skipped.slice(0, 8), people.skipped.length) }],
    people.more && ["say.note.first80"],
  ]);

/** 복제 요약. 옮겨 담는 것·빼는 것의 수를 값으로 싣는다. groups: 원본처럼 전체로 두는 구성원 묶음의 열쇠(manager·teacher·student). */
export const duplicateSummarySaid = (text, { board, name, bring, counts, groups }) =>
  sayParts(text, [
    ["say.summary.boardDuplicate", { board, name }],
    ...["forms", "posts"].map((key) => [`say.part.${bring.has(key) ? "brought" : "left"}.${key}`, { n: counts[key] }]),
    ["say.note.duplicateKeepsOut"],
    groups.length ? ["say.note.duplicateGroups", { groupsSays: groups.map((key) => `say.word.group.${key}`).join(",") }] : ["say.note.duplicateOnlyMe"],
  ]);

/** 새 보드 만들기 요약(표가 함께 있어 취소·만료된 카드에서 보인다). */
export const createSummarySaid = (text, data, season) =>
  sayParts(text, [
    ["say.summary.boardCreate", { name: data.name, scopeSay: season ? "say.value.thisSeasonOnly" : "say.value.allSeasons", viewSay: `say.word.view.${data.view || "table"}` }],
    data.description && ["say.part.newDescription", { value: data.description }],
    ["say.note.boardStartsPrivate"],
  ]);
