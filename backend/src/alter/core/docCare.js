/**
 * 다 쓴 문서에서 읽는 사람에게 갈 수 없는 곳을 코드로 본다. No domain imports.
 * 2026-12-28 teacher 23차를 사람이 읽듯 읽어 찾았다: 학생에게 나눠 줄 글의 문제 바로 밑에 정답이 있고(끝에 교사용 정답이 또 있음),
 * 평가 계획서에 「이번 자료에서는 관련 학교 지침을 찾지 못했습니다」, 적어 달라던 「향후 조치」는 「(추후 작성)」 한 줄이었다.
 */
const HEADING = /^\s*#{1,4}\s/;
const LEAD = /^[\s>*\-•\d.]+/;
const ANSWER = "정답";
const FOR_TEACHER = "교사용";
const LATER = "(추후";
const SCHOOL = "학교";
const SOURCE = "자료에서";
const RECORD = "기록에";
const NOT_FOUND = "찾지 못";
const NOT_SEEN = "확인되지 않";

const plain = (line) => line.replace(/\*/g, "").replace(LEAD, "").trim();
const isAnswerLine = (line) => {
  const text = plain(line);
  return text.startsWith(ANSWER) && /^\s*[:：]/.test(text.slice(ANSWER.length));
};

/** 교사용 정답을 끝에 따로 둔 문서면 문제 밑에 적은 정답 줄을 뺀다. 끝의 정답이 문제 밑의 것보다 적으면 그대로 둔다. */
export const withoutInlineAnswers = (content) => {
  const lines = String(content || "").split("\n");
  const at = lines.findIndex((line) => HEADING.test(line) && line.includes(ANSWER) && line.includes(FOR_TEACHER));
  if (at < 0) return String(content || "");
  const inline = lines.slice(0, at).filter(isAnswerLine).length;
  const listed = lines.slice(at + 1).filter((line) => plain(line)).length;
  return inline < 2 || listed < inline ? lines.join("\n") : lines.filter((line, i) => i > at || !isAnswerLine(line)).join("\n");
};

/** Alter가 학교 자료·기록을 찾아본 사정을 말하는 글인가. */
const tellsLookup = (text) => (text.includes(SOURCE) && text.includes(NOT_FOUND)) || (text.includes(SCHOOL) && text.includes(RECORD) && (text.includes(NOT_SEEN) || text.includes(NOT_FOUND)));

/** 찾아본 사정은 답에서 할 말이지 문서에 남길 말이 아니다. 그 문장·괄호만 뺀다. 사용자가 적어 준 말이면 둔다. */
export const withoutLookupTalk = (content, said = "") => {
  if (tellsLookup(String(said || ""))) return String(content || "");
  return String(content || "")
    .split("\n")
    .flatMap((line) => {
      if (line.trim().startsWith("|") || !tellsLookup(line)) return [line];
      const open = line.replace(/\s*\([^()]*\)/g, (part) => (tellsLookup(part) ? "" : part));
      const kept = open.split(/(?<=[.!?])\s+(?=\S)/).filter((one) => !tellsLookup(one)).join(" ");
      return plain(kept) ? [kept] : [];
    })
    .join("\n");
};

/** 제목 아래가 「(추후 작성)」 같은 자리뿐인 항목의 제목들. 장소·연락처처럼 아직 모르는 값 한 칸이 아니라 항목 전체가 빈 것이다. */
export const blankSections = (content) => {
  const lines = String(content || "").split("\n");
  return lines.flatMap((line, i) => {
    if (!HEADING.test(line)) return [];
    const next = lines.findIndex((one, j) => j > i && HEADING.test(one));
    const body = lines.slice(i + 1, next < 0 ? undefined : next).map(plain).filter(Boolean);
    return body.length && body.every((one) => one.startsWith(LATER) && one.endsWith(")")) ? [line.replace(/^\s*#+\s*/, "").trim().slice(0, 40)] : [];
  });
};
