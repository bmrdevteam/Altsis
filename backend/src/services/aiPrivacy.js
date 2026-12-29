/**
 * 바깥 AI로 나가는 글에서 주민등록번호·휴대폰 번호·이메일을 가리고, 받은 답에서 되돌린다(DB 없음).
 *
 * 스킬마다 maskSensitiveText를 부르게 했더니 평가·기록·문서 초안처럼 빠뜨린 곳이 열 군데였다. 그래서 모델을 부르는
 * 한 곳(aiProvider의 generateText·generateTextStream)에서 모두 가린다. 값마다 번호를 붙여(「[연락처1]」) 답에 다시
 * 넣으므로, 사용자가 준 번호를 담은 초안도 그대로 나온다. 표는 요청 하나 동안만 메모리에 둔다.
 * 사람 이름은 여기서 가리지 않는다(이름을 가리는 길은 alter/aiTask/people.js).
 */
import { SENSITIVE_PATTERNS } from "./aiSafety.js";

const mapStrings = (value, change) => {
  if (typeof value === "string") return change(value);
  if (Array.isArray(value)) return value.map((one) => mapStrings(one, change));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, mapStrings(one, change)]));
  return value;
};

const mapCalls = (calls, change) => calls.map((call) => ({ ...call, arguments: mapStrings(call.arguments, change) }));

/** 그림 자료(base64)는 글이 아니므로 건드리지 않는다. */
const mapContent = (content, change) =>
  Array.isArray(content) ? content.map((part) => (part?.type === "text" ? { ...part, text: change(String(part.text ?? "")) } : part)) : mapStrings(content, change);

/**
 * @param {{ systemInstruction?: string, messages?: object[] }} request
 * @returns {{ request: { systemInstruction?: string, messages?: object[] }, restore: (result: any) => any }}
 */
export const hideContacts = ({ systemInstruction, messages }) => {
  const labels = new Map(); // 값 → 별칭
  const values = new Map(); // 별칭 → 값
  const written = JSON.stringify([systemInstruction, (messages || []).map((message) => mapContent(message?.content, String))]);
  const labelOf = (value, replacement) => {
    if (labels.has(value)) return labels.get(value);
    let n = 1;
    const make = () => replacement.replace("]", `${n}]`);
    // 글에 이미 적힌 「[연락처1]」과 겹치면 답을 되돌릴 때 다른 번호가 들어간다.
    while (values.has(make()) || written.includes(make())) n += 1;
    labels.set(value, make());
    values.set(make(), value);
    return make();
  };
  const hide = (text) => SENSITIVE_PATTERNS.reduce((out, { regex, replacement }) => out.replace(regex, (value) => labelOf(value, replacement)), text);
  const show = (text) => text.replace(/\[[^\][]{1,12}\]/g, (label) => values.get(label) ?? label);

  const request = {
    systemInstruction: mapStrings(systemInstruction, hide),
    messages: messages?.map((message) => ({
      ...message,
      content: mapContent(message?.content, hide),
      ...(message?.toolCalls ? { toolCalls: mapCalls(message.toolCalls, hide) } : {}),
    })),
  };
  const restore = (result) =>
    !values.size || !result
      ? result
      : { ...result, ...(typeof result.text === "string" ? { text: show(result.text) } : {}), ...(result.toolCalls ? { toolCalls: mapCalls(result.toolCalls, show) } : {}) };
  return { request, restore };
};
