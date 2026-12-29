/**
 * 요청 묶음(2026-12-20, 계획 「Alter AI 기능 세 갈래 정리」 1a). AI 작업 요청의 모든 길(문서·활동, 응답·학습계획서·양식,
 * 그림, 웹 조사)이 이 한 조립기를 지난다. DB를 부르지 않는다.
 *
 * 왜: 길마다 요청을 따로 지어 실리는 것이 제각각이었다. 스킬 길은 작성 규칙을 따로 붙인 파일로만 보내 카드와 글에 보이지
 * 않았고(공유 창이 글과 파일 중 하나만 넘기는 앱이면 빠졌다), 그림·웹 조사·문서 길에는 화면 자료가 아예 없었다.
 *
 * 계약:
 * - 묶음은 다섯 칸이다: 할 일(task), 자료(material, 이름 붙은 글 여럿), 학교 지침(guidelines), 돌려줄 모양(shape, 한 줄에 규칙 하나인 글), 가림은 부르는 쪽.
 * - 할 일·자료·돌려줄 모양 중 빈 칸이 있으면 요청을 만들지 않고 빠진 칸 이름을 돌려준다(missing).
 * - 지침이 없으면 없다고 글에 적는다(말없이 빠지지 않게).
 * - 결과는 글 하나다. 공유 창이 글만 넘겨도 할 일·자료·지침·모양이 모두 간다. 파일은 부르는 쪽이 큰 자료(지금 문서·첨부)에만 쓴다.
 * - 답변 첫 줄 표시(answerMark)는 모양 칸 맨 앞에 늘 들어간다. 답을 어느 요청에 붙일지 이 표시로 찾는다.
 */
import { answerMark, requestMark } from "./contract.js";

/** 지침 칸이 비었을 때 글에 적는 말. */
export const NO_GUIDELINES = "따로 정한 지침이 없어요. 학교에서 쓰는 글답게 공손하고 분명하게 써 주세요.";

/** 한 자료 칸의 상한. 넘으면 자르고 잘랐다고 적는다(화면 자료는 수만 자가 될 수 있다). */
export const PART_MAX = 12_000;

const textOf = (value) => (typeof value === "string" ? value.trim() : "");
const count = (n) => n.toLocaleString("ko-KR");

const clipPart = (text) => (text.length <= PART_MAX ? text : `${text.slice(0, PART_MAX)}\n\n(여기서 잘렸어요: 전체 ${count(text.length)}자)`);

/**
 * 빠진 칸 이름. 비면 묶음을 만들 수 있다.
 * @param {{ task?: string, material?: Array<{ label: string, text: string }>, shape?: string }} b
 */
/** 돌려줄 모양은 한 줄에 규칙 하나인 글이다. */
const shapeLines = (shape) => String(shape || "").split("\n").map(textOf).filter(Boolean);

export const missingSlots = ({ task, material = [], shape = "" } = {}) => {
  const missing = [];
  if (!textOf(task)) missing.push("할 일");
  if (!material.some((part) => textOf(part?.text))) missing.push("자료");
  if (!shapeLines(shape).length) missing.push("돌려줄 모양");
  return missing;
};

/**
 * 요청 묶음을 글 하나로 짓는다.
 * @param {{ code: string, title: string, task: string, material: Array<{ label: string, text: string }>, guidelines?: string, shape: string }} b
 * @returns {{ text: string, sections: Array<{ label: string, chars: number }> } | { missing: string[] }}
 */
export const assembleRequest = ({ code, title, task, material = [], guidelines = "", shape = "" }) => {
  const missing = missingSlots({ task, material, shape });
  if (missing.length) return { missing };
  const parts = material.filter((part) => textOf(part?.text)).map((part) => ({ label: textOf(part.label) || "자료", text: clipPart(textOf(part.text)) }));
  const school = textOf(guidelines) || NO_GUIDELINES;
  const lines = shapeLines(shape);
  const text = [
    `${requestMark(code)} ${textOf(title) || "작업"}`,
    "",
    "## 할 일",
    textOf(task),
    "",
    "## 자료",
    ...parts.flatMap((part) => [`### ${part.label}`, part.text, ""]),
    "## 학교 지침",
    school,
    "",
    "## 돌려주는 모양",
    `- 답변 첫 줄에 ${answerMark(code)} 을 그대로 적어 주세요.`,
    ...lines.map((line) => (line.startsWith("- ") ? line : `- ${line}`)),
  ].join("\n");
  const sections = [
    { label: "할 일", chars: textOf(task).length },
    ...parts.map((part) => ({ label: part.label, chars: part.text.length })),
    { label: "학교 지침", chars: textOf(guidelines).length },
  ];
  return { text, sections };
};

/** 빠진 칸을 선생님께 알리는 말. */
export const missingText = (missing) => `AI 작업 요청을 만들지 못했어요. 빠진 것: ${missing.join(", ")}.`;
