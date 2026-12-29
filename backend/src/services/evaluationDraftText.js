/**
 * 평가 초안 글의 규칙. 학생 기록에 그대로 남는 글이라 세 가지를 코드로 지킨다.
 *  - 문체: 묶음마다 「~함」과 「~습니다」로 갈렸다(2026-12-29 ev-other-rewrite). 그 표에 이미 쓰인 문체를 코드가 세어 하나로 정한다.
 *  - 자료 사정: 「활동 기록이 확인되지 않아」는 교사에게 할 말이지 학생 기록이 아니다. 그 문장만 뺀다.
 *  - 이미 쓴 글: 「다시 써 줘」에 지금 글을 주지 않아 교사가 적은 관찰이 「과제를 제출함」으로 바뀌었다. 지금 글을 근거로 준다.
 *  - 비운 까닭: 기록이 있는데 글이 안 나온 학생을 「기록이 비어 있다」고 알리지 않는다.
 */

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
