/**
 * 바깥 AI로 나가는 글에서 주민등록번호·휴대폰 번호·이메일과 학생 이름을 가리고, 받은 답에서 되돌린다(DB 없음).
 *
 * 스킬마다 maskSensitiveText를 부르게 했더니 평가·기록·문서 초안처럼 빠뜨린 곳이 열 군데였다. 그래서 모델을 부르는
 * 한 곳(aiProvider의 generateText·generateTextStream)에서 모두 가린다. 값마다 번호를 붙여(「[연락처1]」) 답에 다시
 * 넣으므로, 사용자가 준 번호를 담은 초안도 그대로 나온다. 표는 요청 하나 동안만 메모리에 둔다.
 * 학생 이름(「[학생1]」)은 studentNameScope.js로 감싼 호출에서만 가린다. 다른 AI 앱에 맡기는 요청은 따로 가린다(alter/aiTask/people.js).
 */
import { SENSITIVE_PATTERNS, particle } from "./aiSafety.js";
import { findStudentNames } from "./studentNames.js";

const NAME_NOTE = `글에 있는 [학생1] 같은 표시는 학생의 이름을 가린 것입니다. [학생1 이름]은 그 학생을 성 없이 부른 것입니다. 이름을 쓸 자리에는 대괄호까지 그대로 쓰고, 번호를 바꾸거나 새로 만들지 마세요. 뒤에 붙는 조사는 「[학생1]은」처럼 하나만 쓰세요.`;
/** 별칭 바로 뒤에 홀로 붙은 조사. 모델은 「[학생1]」의 받침을 모르므로 되돌린 이름에 맞춘다. 「[학생1]은/는」「[학생1]은(는)」처럼 둘을 다 적은 것도 하나로 읽는다. */
const PAIRS = Object.fromEntries("은/는 이/가 을/를 과/와 으로/로".split(" ").flatMap((pair) => pair.split("/").map((one) => [one, pair])));
const JOSA = Object.keys(PAIRS).join("|");
const LABEL = new RegExp(`(\\[[^\\][]{1,12}\\])(?:(${JOSA})(?:/(?:${JOSA})|\\((?:${JOSA})\\))?(?![\\uAC00-\\uD7A3]))?`, "g");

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
 * @param {{ systemInstruction?: string, messages?: object[], studentNames?: string[] }} request
 * @returns {{ request: { systemInstruction?: string, messages?: object[] }, restore: (result: any) => any }}
 */
export const hidePersonal = ({ systemInstruction, messages, studentNames = [] }) => {
  const labels = new Map(); // 값 → 별칭
  const values = new Map(); // 별칭 → 값
  const people = new Set(); // 사람을 가리키는 별칭
  const written = JSON.stringify([systemInstruction, (messages || []).map((message) => [mapContent(message?.content, String), message?.toolCalls])]);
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
  const found = findStudentNames(written, studentNames);
  const labelOfStudent = (match) => {
    const { name, given, short } = found.read(match);
    const label = name ? labelOf(name, "[학생]") : labelOf(given, "[이름]");
    people.add(label);
    if (!name) return label;
    // 글에 성을 뺀 이름이 없어도 모델은 「[학생1 이름]」을 쓴다(「성 없이 불러 주세요」, #3223 120묶음). 늘 되돌릴 수 있게 함께 적어 둔다.
    const called = label.replace("]", " 이름]");
    values.set(called, given || short);
    people.add(called);
    return given ? called : label;
  };
  const hide = (text) => {
    const out = SENSITIVE_PATTERNS.reduce((rest, { regex, replacement }) => rest.replace(regex, (value) => labelOf(value, replacement)), text);
    return found ? out.replace(found.pattern, labelOfStudent) : out;
  };
  const show = (text) =>
    text.replace(LABEL, (whole, label, josa = "") => {
      const value = values.get(label);
      if (value === undefined) return whole;
      return value + (josa && people.has(label) ? particle(value, PAIRS[josa]) : whole.slice(label.length));
    });

  const hidden = {
    systemInstruction: mapStrings(systemInstruction, hide),
    messages: messages?.map((message) => ({
      ...message,
      content: mapContent(message?.content, hide),
      ...(message?.toolCalls ? { toolCalls: mapCalls(message.toolCalls, hide) } : {}),
    })),
  };
  const request = people.size ? { ...hidden, systemInstruction: [hidden.systemInstruction, NAME_NOTE].filter(Boolean).join("\n\n") } : hidden;
  const restore = (result) =>
    !values.size || !result
      ? result
      : { ...result, ...(typeof result.text === "string" ? { text: show(result.text) } : {}), ...(result.toolCalls ? { toolCalls: mapCalls(result.toolCalls, show) } : {}) };
  return { request, restore };
};
