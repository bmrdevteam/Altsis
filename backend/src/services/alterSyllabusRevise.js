/**
 * 같은 대화에서 방금 만든 강의계획서 초안을 이어 고친다. No DB.
 * 초안 스킬이 앞 초안을 모른 채 매번 새로 써서, 「7주차에 표 추가」에 1~6주차까지 다른 수업으로 바뀌고 「핵심을 요약해서
 * 붙여 줘」에는 원문이 없다고 되물었다(#2953). 화면이 앞 초안을 보내고, 말한 칸만 다시 쓰고 나머지는 앞 글을 그대로 둔다.
 */
import { pickTargetLabels, wantsRewrite } from "../alter/tools/lib/evaluationDraftTarget.js";

/** 「학습내용.7주차」처럼 앞에 묶음 이름이 붙은 칸도 「7주차」로 가리킨다(#2953 재시험: 못 찾아 모든 칸을 다시 썼다). */
const numberedPart = (name, message) =>
  String(name).split(/[\s.,·>()/_-]+/).some((part) => {
    if (part.length < 2 || !/^\d/.test(part)) return false;
    const at = message.indexOf(part);
    return at >= 0 && !/\d/.test(message[at - 1] || "");
  });

const textOf = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * @param {{ fields: { id?: string, name: string }[], prior?: { field: string, value: string }[], screen?: object, message?: string }} input
 * screen: 화면 칸의 지금 값. 초안을 넣고 고쳤으면 화면이 더 새것이다.
 * @returns {{ fields: object[], block: string, finish: (items: object[]) => object[], summary: (items: object[], said: string, parts: number) => string, apply: (draft: object, parts: number) => object } | null} 이어 고칠 앞 초안이 없으면 null
 */
export const syllabusRevision = ({ fields = [], prior = [], screen = {}, message = "" } = {}) => {
  const drafted = new Map((Array.isArray(prior) ? prior : []).map((one) => [String(one?.field || ""), textOf(one?.value)]));
  const before = new Map(fields.map((field) => [field.name, textOf(screen?.[field.id]) || textOf(screen?.[field.name]) || drafted.get(field.name) || ""]));
  if (!fields.some((field) => drafted.get(field.name))) return null;
  const names = fields.map((field) => field.name);
  const numbered = names.filter((name) => numberedPart(name, String(message)));
  const named = wantsRewrite(message) ? [] : numbered.length ? numbered : pickTargetLabels(names, message);
  const target = named.length ? fields.filter((field) => named.includes(field.name)) : fields;
  const block = `
## 앞 초안 (이 대화에서 방금 만든 것. 이번 요청은 이 초안을 고치는 말)
${fields.map((field) => `### ${field.name}\n${before.get(field.name) || "(비어 있음)"}`).join("\n")}

- 요청이 바꾸라고 한 곳만 바꾸고, 나머지 문장은 앞 초안 글자 그대로 value에 옮깁니다. 주제·주차 흐름·시간 배분을 새로 짜지 않습니다.
- 더하거나 요약해 붙이라는 말은 앞 초안을 원문으로 씁니다. 「문서 끝」처럼 칸을 말하지 않은 자리는 말한 내용이 든 칸의 끝입니다.
- 표·목록·예시·자료를 더하라는 말이면 그 내용을 다 채워 value 안에 직접 씁니다. 「…표를 작성한다」처럼 학생이 만드는 활동으로 바꿔 적지 않습니다. 칸은 서식 없는 글이라 표는 줄을 바꿔 「항목: 한쪽 / 다른 쪽」 꼴로 항목마다 한 줄씩 씁니다.
- 요청이 앞 초안과 다른 새 수업을 써 달라는 말일 때만 새로 씁니다.
- summary에는 이번에 바꾼 것만 한두 문장으로 씁니다.
`;
  const finish = (items) => {
    const written = new Map(items.map((one) => [one.field, one.value]));
    return fields.map(({ name }) => ({ field: name, value: written.get(name) || before.get(name) || "" }));
  };
  /** 여러 번에 나눠 쓴 턴의 요약은 첫 묶음만 보고 쓴 말이라 「표는 넣지 않았다」고 어긋났다. 달라진 칸은 코드가 안다. */
  const summary = (items, said, parts) => {
    if (parts < 2) return said;
    const changed = items.filter((one) => before.has(one.field) && one.value !== before.get(one.field)).map((one) => one.field);
    return changed.length ? `앞 초안에서 이 항목을 고쳤습니다: ${changed.join(", ")}. 나머지는 그대로입니다.` : "앞 초안에서 달라진 항목이 없습니다. 고칠 곳을 항목 이름으로 말해 주세요.";
  };
  const apply = (draft, parts) => {
    const items = finish(draft.items);
    return { ...draft, items, summary: summary(items, draft.summary, parts) };
  };
  return { fields: target, block, finish, summary, apply };
};
