/**
 * 안 냈거나 평가가 빈 학생이 선생님께 보낸 1:1 메시지.
 * 「왜 비어 있는 것 같은지 다른 기록이랑 맞춰 봐 줘」에 모델이 평가와 제출만 읽고, 그 학생이 사정을 적어 보낸 메시지가 있는 줄 몰랐다(2027-01-01 비교 측정).
 * 학교가 1:1 메시지 읽기를 켜 이 턴에 도구가 있을 때만, 이름이 나온 학생과의 대화만 읽는다.
 */
import { dataBlock } from "../../core/untrusted.js";
import readDirectMessages from "../../tools/defs/readDirectMessages.tool.js";
import { directReadsOf } from "../../tools/lib/directInbox.js";

const STUDENTS = 30; // 반 전체가 안 낸 활동이면 누구의 사정을 묻는 것이 아니다
const TALKS = 4;
const DAYS = 30;
const NOTE = "위 결과에서 안 냈거나 평가가 빈 학생과 최근 30일에 나눈 1:1 메시지입니다. 물은 것의 까닭이나 사정이 적혀 있으면 누가 무엇이라고 했는지 답에 넣고, 관계없는 말은 적지 않습니다.";

const nameOfRow = (row) => String(row?.name || "");
/** 읽은 결과에서 안 낸 학생과 평가가 빈 학생의 이름 */
export const missingNamesIn = (outs) => [
  ...new Set(outs.flatMap(({ out }) => [...(out?.beside || []).map(nameOfRow), ...(out?.forms || []).flatMap((form) => form.missingNames || [])]).filter(Boolean)),
];

/** @returns {Promise<string>} 모델에게 줄 글. 읽을 대화가 없으면 "" */
export const messagesFromMissing = async ({ at, outs, tools, run }) => {
  const names = missingNamesIn(outs);
  if (!names.length || names.length > STUDENTS || !tools.includes(readDirectMessages)) return "";
  const rooms = await directReadsOf(at).loadDirectRooms(at).catch(() => []);
  const people = new Map(rooms.filter((room) => names.includes(room.other?.userName)).map((room) => [room.other.userId, room.other]));
  const read = await Promise.all([...people.keys()].slice(0, TALKS).map((who) => run(readDirectMessages, at, { with: who, days: DAYS }).catch(() => null)));
  const found = read.filter((out) => out?.count > 0);
  return found.length ? [NOTE, ...found.map((out) => dataBlock("read_result", String(out.summary), { attrs: { name: readDirectMessages.name } }))].join("\n\n") : "";
};
