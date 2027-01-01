/**
 * 안 냈거나 평가가 빈 학생과 나눈 1:1 메시지가 있다고 알리는 한 줄.
 * 「왜 비어 있는 것 같은지 다른 기록이랑 맞춰 봐 줘」에 모델이 평가와 제출만 읽고, 그 학생이 사정을 적어 보낸 메시지가 있는 줄 몰랐다(2027-01-01 비교 측정).
 * 학교가 1:1 메시지 읽기를 켜 이 턴에 도구가 있을 때만 알린다. 내용은 싣지 않는다: 대화에는 상담처럼 이 일과 관계없는 말도 있고,
 * 까닭을 묻지 않은 턴에 실었더니 학생이 선생님께만 한 말을 학부모 문자에 옮겨 적었다(mixB45). 모델이 그 일의 낱말로 찾아 맞는 것만 읽는다.
 */
import readDirectMessages from "../../tools/defs/readDirectMessages.tool.js";
import { directReadsOf } from "../../tools/lib/directInbox.js";

const STUDENTS = 30; // 반 전체가 안 낸 활동이면 누구의 사정을 묻는 것이 아니다
const TALKS = 4;

/** 읽은 결과에서 안 낸 학생과 평가가 빈 학생의 이름 */
const missingNamesIn = (outs) => [
  ...new Set(outs.flatMap(({ out }) => [...(out?.beside || []).map((row) => String(row?.name || "")), ...(out?.forms || []).flatMap((form) => form.missingNames || [])]).filter(Boolean)),
];

/** @returns {Promise<string>} 모델에게 줄 글. 대화가 없으면 "" */
export const messagesFromMissing = async ({ at, outs, tools }) => {
  const names = missingNamesIn(outs);
  if (!names.length || names.length > STUDENTS || !tools.includes(readDirectMessages)) return "";
  const rooms = await directReadsOf(at).loadDirectRooms(at).catch(() => []);
  const people = [...new Set(rooms.map((room) => room.other?.userName).filter((name) => names.includes(name)))].slice(0, TALKS);
  if (!people.length) return "";
  return `${people.join(", ")} 학생과 나눈 1:1 메시지가 있습니다. 교사가 까닭을 묻거나 사정을 알면 반영하라고 했으면 답하기 전에 학생마다 도구 ${readDirectMessages.name} 하나씩(with에 이름, query에 그 활동이나 수업을 가리키는 짧은 낱말 하나, 예: 「보고서」)으로 읽고, 누가 무엇이라고 했는지 답에 넣습니다. 까닭을 묻지 않았으면 읽지 않고 메시지가 있다는 말도 하지 않습니다. 학생이 선생님께만 한 말은 학부모나 다른 학생에게 보낼 글에 옮기지 않습니다.`;
};
