/**
 * manage_board 확인 카드 요약(표가 없는 카드: 복제·사람 넣고 빼기, 표가 있는 만들기)의 「종류와 값」(다른 언어 화면용).
 * 한국어 글은 도구가 지금까지와 같은 글자로 만들어 넘기고, 여기는 옆에 싣는 조각 목록만 붙인다(core/say.js sayParts).
 * 복제 문장의 한국어 조각(옮겨 담는 것·빼는 것)도 여기서 만든다.
 * 사람 이름은 사용자 글이라 값 그대로 싣고, 역할·학년 덧말(「학생 2학년」) 대신 아이디를 붙인다(낱말이 섞이지 않게).
 */
import { listParam, sayParts } from "../../core/say.js";
import { recipientParam } from "./directRecipients.js";
import { particle } from "../../core/particle.js";

/** 복제에 옮겨 담을 것(말이 없으면 화면 복제처럼 활동·글 둘 다). */
export const broughtLine = (bring) => {
  const words = BRING_WORDS.filter(([key]) => bring.has(key)).map(([, word]) => word);
  const left = BRING_WORDS.filter(([key]) => !bring.has(key)).map(([, word]) => word);
  return `${words.join("과 ")}${particle(words[words.length - 1], "은/는")} 비공개로 담겨 있어, 확인한 뒤 공개하면 됩니다.${left.length ? ` ${left.join("·")}${particle(left[left.length - 1], "은/는")} 옮기지 않았습니다.` : ""}`;
};
export const bringing = (data) => new Set(data.bring?.length ? data.bring : ["forms", "posts"]);
const quoteless = (words, pair) => `${words.join("·")}${particle(words[words.length - 1], pair)}`;
const BRING_WORDS = [["forms", "활동"], ["posts", "글"]];
/** 카드 문장: 옮기는 것과 빼는 것을 개수로. 옮길 것이 0개면 그 사실을 먼저 말한다(활동만 가져가려는데 활동이 없는 경우, 2026-12-12 햇살중). */
export const bringLine = (bring, counts) => {
  const taken = BRING_WORDS.filter(([key]) => bring.has(key)).map(([key, word]) => `${word} ${counts[key]}개`);
  const left = BRING_WORDS.filter(([key]) => !bring.has(key)).map(([key, word]) => `${word} ${counts[key]}개`);
  const empty = BRING_WORDS.filter(([key]) => bring.has(key) && !counts[key]).map(([, word]) => word);
  const head = empty.length ? `원본에 옮길 ${quoteless(empty, "이/가")} 없어 그 부분은 빈 채로 만들어집니다. ` : "";
  const keep = `${taken.join("와 ")}${left.length ? "만" : "를 모두"} 비공개로 옮겨 담고`;
  const drop = left.length ? `, ${quoteless(left, "은/는")} 옮기지 않으며` : "";
  return `${head}${keep}${drop}, 응답·댓글은 옮기지 않습니다.`;
};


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
