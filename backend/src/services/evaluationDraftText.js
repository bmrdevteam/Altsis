/**
 * 평가 초안 글의 규칙. 학생 기록에 그대로 남는 글이라 세 가지를 코드로 지킨다.
 *  - 문체: 묶음마다 「~함」과 「~습니다」로 갈렸다(2026-12-29 ev-other-rewrite). 그 표에 이미 쓰인 문체를 코드가 세어 하나로 정한다.
 *  - 자료 사정: 「활동 기록이 확인되지 않아」는 교사에게 할 말이지 학생 기록이 아니다. 그 문장만 뺀다.
 *  - 이미 쓴 글: 「다시 써 줘」에 지금 글을 주지 않아 교사가 적은 관찰이 「과제를 제출함」으로 바뀌었다. 지금 글을 근거로 준다.
 *  - 비운 까닭: 기록이 있는데 글이 안 나온 학생을 「기록이 비어 있다」고 알리지 않는다.
 */

import { namesTopic } from "./aiAlterPublic.js";

const NAMES_MAX = 5;
const CURRENT_MAX = 1500;
const STYLES = {
  noun: { rule: "모든 문장을 「~함」「~임」「~보임」처럼 명사형으로 끝냄", sample: "수업에서 자료를 비교해 자기 생각의 근거를 설명함." },
  polite: { rule: "모든 문장을 「~했습니다」「~입니다」로 끝냄", sample: "수업에서 자료를 비교해 자기 생각의 근거를 설명했습니다." },
};

const sentencesOf = (text) => String(text || "").split(/(?<=[.!?])\s+/).map((one) => one.trim()).filter(Boolean);
const isPolite = (text) => String(text).replace(/[\s."'!?]+$/, "").endsWith("니다");

/** 그 항목에 이미 쓰인 글의 문체. 쓰인 글이 없으면 명사형(학교생활기록부의 문체)이다. */
export const evaluationStyle = (rows = [], labels = []) => {
  const written = rows.flatMap((row) => labels.map((label) => String(row?.evaluation?.[label] ?? "").trim())).filter((text) => sentencesOf(text).length > 0 && text.length >= 15);
  const polite = written.filter(isPolite).length;
  return polite * 2 > written.length ? STYLES.polite : STYLES.noun;
};

/** 두 방식(새로 쓰기·빈칸 채우기)이 함께 지키는 글 규칙. */
export const evaluationWritingRules = (style) =>
  [
    `- 문체: 작성 지침이나 교사 요청에 정한 문체가 없으면 ${style.rule}. 학생마다 다르게 쓰지 마세요.`,
    "- 이 글은 학생 기록에 그대로 남습니다. 기록이 있는지 없는지, 무엇을 확인하지 못했는지, 교사가 더 볼 것은 쓰지 마세요.",
    "- 등급·점수는 글에 적지 말고 무엇을 할 줄 아는지로 푸세요.",
    "- 근거가 적은 학생은 한 문장이어도 됩니다. 근거에 없는 태도·참여·노력으로 길이를 채우지 마세요.",
    "- 근거에 적힌 행동까지만 쓰세요. 했다고 적히지 않은 「정리함」「설명함」「분석함」「도움을 줌」을 뒤에 이어 붙이지 마세요.",
    "- 등급·점수나 제출했다는 것 말고 쓸 사실이 없는 학생은 초안 자리에 「근거 없음」이라고만 적으세요. 교사 요청에 그 학생의 사실이 있으면 그것으로 쓰세요.",
  ].join("\n");

/** 「다시 써 줘」에 주는 지금 쓰인 글(학생마다). */
export const currentTextLines = (row, labels = []) => {
  const lines = labels.map((label) => [label, String(row?.evaluation?.[label] ?? "").replace(/\s+/g, " ").trim()]).filter(([, text]) => text);
  return lines.length ? [`지금 쓰인 글(교사가 본 사실. 빠뜨리지 말 것):\n${lines.map(([label, text]) => `  - ${label}: ${text.slice(0, CURRENT_MAX)}`).join("\n")}`] : [];
};

/** 자료 사정을 말하는 문장만 뺀 글. 남는 문장이 없으면 빈 글이다. */
export const withoutEvidenceTalk = (text, admits) => sentencesOf(text).filter((one) => !admits(one)).join(" ");

/** 기록은 있지만 쓸 글이 나오지 않은 학생을 알리는 한 문장. */
export const describeUnwrittenStudents = (rows = []) => {
  const names = rows.map((row) => String(row?.studentName || row?.studentId || "").trim()).filter(Boolean);
  if (!names.length) return "";
  const rest = names.length > NAMES_MAX ? ` 외 ${names.length - NAMES_MAX}명` : "";
  return `${names.slice(0, NAMES_MAX).join(", ")}${rest} 학생은 있는 기록만으로 쓸 만한 글이 나오지 않아 비워 두었습니다. 수업에서 본 점을 한 줄 적어 그 학생만 다시 부탁해 주세요.`;
};

/** 좋은 글이 어떤 것인지 한 짝으로 보인다. 메모에 있는 사실만으로 쓰고, 그 장면에서 드러난 것을 말한다. */
const SAMPLES = {
  course: {
    notes: "측정값이 이상해서 다시 잼. 축 단위 잘못 쓴 것 스스로 찾음. 모둠 발표에서 그래프로 설명",
    text: "측정값이 예상과 어긋나자 넘기지 않고 다시 재었으며, 그래프 축의 단위를 잘못 쓴 것을 스스로 찾아 바로잡음. 고친 그래프로 모둠의 결과를 설명하며 자료를 근거로 말하는 힘을 보임.",
  },
  life: {
    notes: "체육 시간에 넘어진 친구 부축해서 보건실 감. 회의 때 의견 안 나오면 먼저 손 듦. 2학기에 결석 줄음",
    text: "체육 시간에 넘어진 친구를 부축해 보건실까지 함께 가는 등 도움이 필요한 순간에 먼저 움직임. 학급 회의에서 의견이 나오지 않을 때 먼저 손을 들어 이야기의 물꼬를 트며, 2학기에는 결석을 줄여 스스로 생활을 가다듬는 모습을 보임.",
  },
};

/** @param {"course"|"life"} kind 수업 기록·생활 기록 */
export const recordSample = (kind) => {
  const { notes, text } = SAMPLES[kind];
  return `## 견본 (다른 학생의 것. 짜임만 보고 사실과 표현은 옮기지 말 것)\n- 메모: ${notes}\n- 글: ${text}\n메모의 장면마다 무엇이 드러났는지를 이어 말하고, 메모에 없는 장면·까닭·결과는 넣지 않습니다. 문체는 위 규칙을 따릅니다.`;
};

/** 부르는 이름: 「[시험] 가온」의 앞 꼬리표를 뗀다. 선생님은 꼬리표 없이 「가온만」이라고 적는다. */
export const calledName = (row) => String(row?.studentName || "").replace(/^\s*\[[^\]]*\]\s*/, "").trim();

/** 요청 글이 이 학생의 이름을 들었는가. 더 긴 이름의 앞부분이면 아니다. */
export const saysAbout = (message, row) => {
  const name = calledName(row);
  const at = name.length < 2 ? -1 : String(message || "").indexOf(name);
  return at >= 0 && !/[0-9A-Za-z]/.test(String(message)[at + name.length] || "");
};

/** 「초안 써 줘」 말고 다른 내용이 부탁에 있는가. */
const ASK_WORDS = "세특 세부능력 특기사항 행동특성 종합의견 생활기록부 생기부 기록 평가 초안 문구 학생 학생들 우리 반 모두 전체 전원 각각 한명씩 빈칸 새로 다시";
export const tellsMore = (message, labels = []) => namesTopic(message, `${ASK_WORDS} ${labels.join(" ")}`);

/** 쓸 근거가 하나도 없을 때의 답: 오류로 끝내지 않고, 칸을 채우거나 본 것을 바로 적는 두 길을 알린다. */
export const askForNotes = (rows = [], labels = []) => {
  const names = rows.map((row) => String(row?.studentName || row?.studentId || "").trim()).filter(Boolean);
  const rest = names.length > NAMES_MAX ? ` 외 ${names.length - NAMES_MAX}명` : "";
  const where = labels.length ? `${labels.join(", ")} 칸을 채우거나, ` : "";
  return `${names.slice(0, NAMES_MAX).join(", ")}${rest} 학생은 근거로 삼을 기록이 없어 초안을 쓰지 않았습니다. ${where}본 것을 여기에 바로 적어 주시면 그 내용으로 씁니다. 예: 「${calledName(rows[0]) || names[0]} 학생은 먼저 손을 들어 의견을 냈어」`;
};

/** 근거가 없어 멈춘 초안(needsNotes)은 오류가 아니라 답으로 돌려준다. 그 밖의 오류는 그대로 던진다. */
export const answeringGaps = (execute) => async (args) => {
  try {
    return await execute(args);
  } catch (err) {
    if (!err?.needsNotes) throw err;
    return { text: err.message, draft: null, tokenUsage: err.tokenUsage || null };
  }
};
