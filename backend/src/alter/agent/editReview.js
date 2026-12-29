/**
 * 고친 문서를 한 번 더 읽어, 이번에 고친 것 때문에 문서 안에서 어긋나게 된 곳만 맞춘다.
 *
 * 초안 검토(reviewDraft.js)는 고친 문서에서 새로 들어간 줄만 본다. 그래서 바뀌지 않은 줄에 남은 앞 값은 아무도 보지 않았다
 * (2026-12-29 연습 업무 채점: 목요일을 빼고 나흘이라면서 기간 칸은 닷새, 늦게 내도 받는다면서 「기한 내 미제출 0점」이 남음).
 * 글자로 셀 수 있는 앞 값은 core/editTruth.js leftoverValues가 고치는 도중에 알리고, 여기서는 뜻이 어긋난 곳을 본다.
 */
import { droppedGivenValues } from "../core/draftChecks.js";
import { applyEdits } from "../core/webApp.js";

const MIN_CHARS = 80;
const MAX_CHARS = 20000;
const MAX_FIXES = 6;
const SHOWN = 3;
const SHOWN_CHARS = 40;

const SYSTEM = `당신은 학교 문서를 고친 뒤 앞뒤가 맞는지 보는 검토자입니다. <request>는 사용자의 이번 부탁이고, <before>는 이번에 없어진 줄, <after>는 새로 들어간 줄, <document>는 고친 문서 전체입니다.
이번에 고친 것 때문에 문서 안에서 서로 어긋나게 된 곳만 찾아 맞춥니다.
- 바꾼 날짜·기간·시각·인원·수량·금액·규칙·이름이 다른 줄·표 칸·합계·제목에는 앞의 것으로 남은 곳
- 하루를 빼거나 순서를 바꿨는데 기간·목록·차례가 그대로인 곳
- 새로 넣은 규칙과 부딪치는 앞 규칙, 없앤 항목·표를 아직 가리키는 말
이번 부탁과 상관없는 곳, 말투, 더 좋은 표현, 빠진 항목은 고치지 않습니다. 사용자가 그대로 두라고 한 곳도 고치지 않습니다. 어느 쪽이 맞는지 이번 부탁과 문서로 알 수 없으면 두세요. 문서와 부탁에 없는 사실은 넣지 않습니다.
답은 JSON 하나입니다. 어긋난 곳이 없으면 {"edits":[]}. 있으면 {"edits":[{"find":"문서에서 글자 그대로, 한 번만 나오는 부분","replace":"맞춘 글"}]}. 어긋난 줄만 넣습니다.`;

const linesOf = (text) => String(text || "").split("\n").map((line) => line.trim()).filter(Boolean);
const only = (mine, other) => {
  const had = new Set(linesOf(other));
  return linesOf(mine).filter((line) => !had.has(line));
};

const editsFrom = (raw) => {
  const text = String(raw || "");
  try {
    const data = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    return (Array.isArray(data?.edits) ? data.edits : []).filter((one) => typeof one?.find === "string" && one.find.trim() && typeof one.replace === "string" && one.find !== one.replace);
  } catch {
    return [];
  }
};

const numbersIn = (text) => String(text || "").replace(/(\d),(?=\d{3})/g, "$1").match(/\d+/g) || [];
/** 문서에도 부탁에도 앞 문서에도 없던 수를 들여오는 고침은 받지 않는다. */
const bringsNumber = (one, known) => numbersIn(one.replace).some((number) => !known.has(Number(number)));

const clip = (text) => {
  const line = text.replace(/\s+/g, " ").replace(/^[#>*\-\s]+/, "").trim();
  return line.length > SHOWN_CHARS ? `${line.slice(0, SHOWN_CHARS)}…` : line;
};
/** 바뀐 줄의 맞춘 뒤 모습. 사용자가 부탁하지 않은 줄이 바뀐 것이라 답에 알린다. */
const fixedLine = (before, after, english) => {
  const now = only(after, before).slice(0, SHOWN).map((line) => `「${clip(line.replace(/[|*]+/g, " "))}」`);
  if (!now.length) return "";
  return english ? `I also updated these lines to match the change: ${now.join(", ")}` : `바꾼 내용에 맞춰 함께 고친 줄입니다: ${now.join(", ")}`;
};

/**
 * @param {{ prior: string, content: string, request: string, generate: Function, english?: boolean }} params
 * @returns {Promise<{ content: string, line: string } | null>} 맞출 곳이 없거나 검토하지 못했으면 null.
 */
export const reviewEdit = async ({ prior, content, request, generate, english = false }) => {
  if (!prior || content.length < MIN_CHARS || content.length > MAX_CHARS) return null;
  const [gone, came] = [only(prior, content), only(content, prior)];
  // 줄이 사라지지 않았으면 덧붙이기만 한 것이고, 앞 문서의 줄이 하나도 남지 않았으면 다른 글이다.
  if (!gone.length || came.length === linesOf(content).length) return null;
  let raw = "";
  try {
    const turn = await generate({
      systemInstruction: SYSTEM,
      messages: [{ role: "user", content: `<request>\n${request}\n</request>\n<before>\n${gone.join("\n")}\n</before>\n<after>\n${came.join("\n")}\n</after>\n<document>\n${content}\n</document>` }],
      tools: [],
      toolChoice: "none",
      forceFinal: true,
    });
    raw = turn?.text || "";
  } catch {
    return null;
  }
  const known = new Set(numbersIn([prior, content, request].join("\n")).map(Number));
  const edits = editsFrom(raw).filter((one) => !bringsNumber(one, known));
  // 많이 바꾸겠다는 답은 어긋난 곳을 맞추는 것이 아니라 다시 쓰는 것이다.
  if (!edits.length || edits.length > MAX_FIXES) return null;
  const { html: next, applied } = applyEdits(content, edits);
  if (!applied || next === content || droppedGivenValues({ request, before: content, after: next }).length) return null;
  return { content: next, line: fixedLine(content, next, english) };
};
