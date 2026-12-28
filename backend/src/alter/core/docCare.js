/**
 * 다 쓴 문서에서 읽는 사람에게 갈 수 없는 곳을 코드로 본다. No domain imports.
 * 2026-12-28 teacher 23차를 사람이 읽듯 읽어 찾았다: 학생에게 나눠 줄 글의 문제 바로 밑에 정답이 있고(끝에 교사용 정답이 또 있음),
 * 평가 계획서에 「이번 자료에서는 관련 학교 지침을 찾지 못했습니다」, 적어 달라던 「향후 조치」는 「(추후 작성)」 한 줄이었다.
 */
import { docKindOf } from "./docSkeletons.js";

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
/** 「정답: 일본」·「(정답: 일본)」·「정답 예: …」의 답. 정답 줄이 아니면 "". */
const answerOf = (line) => {
  const text = plain(line).replace(/^\((.*)\)$/, "$1");
  return text.startsWith(ANSWER) ? (/^\s*\p{L}?\s*[:：]\s*(.+)$/u.exec(text.slice(ANSWER.length))?.[1] || "") : "";
};
const isAnswerLine = (line) => Boolean(answerOf(line));
const NUMBERED = /^\s*\**(\d+)[.)]/;
const LESSON = "차시";
const SCORING = "채점";
/** 끝에 정답이 따로 없이 문제마다 바로 밑에 정답을 적은 글: 정답만 모아 끝의 교사용 자리로 옮긴다. 수업안·채점 기준처럼 교사가 보는 글은 둔다. */
const answersToEnd = (lines) => {
  const text = lines.join("\n");
  if (text.includes(LESSON) || text.includes(SCORING) || lines.some((line) => HEADING.test(line) && line.includes(ANSWER))) return text;
  let number = "";
  const moved = [];
  const kept = lines.filter((line) => {
    number = NUMBERED.exec(line)?.[1] || number;
    if (!isAnswerLine(line)) return true;
    moved.push({ number, answer: answerOf(line) });
    return false;
  });
  const numbers = new Set(moved.map((one) => one.number));
  if (moved.length < 2 || numbers.size !== moved.length || numbers.has("")) return text;
  return `${kept.join("\n").trimEnd()}\n\n## ${ANSWER} (${FOR_TEACHER})\n\n${moved.map((one) => `${one.number}. ${one.answer}`).join("\n")}`;
};

/** 교사용 정답을 끝에 따로 둔 문서면 문제 밑에 적은 정답 줄을 뺀다. 끝의 정답이 문제 밑의 것보다 적으면 그대로 둔다. */
export const withoutInlineAnswers = (content) => {
  const lines = String(content || "").split("\n");
  const at = lines.findIndex((line) => HEADING.test(line) && line.includes(ANSWER) && line.includes(FOR_TEACHER));
  if (at < 0) return answersToEnd(lines);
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

const STEPS = "조치";
const MEASURE = "대책";
const PREVENT = "방지";
const isPlanName = (name) => name.includes(STEPS) || name.includes(MEASURE) || name.includes(PREVENT);
const isLater = (text) => text.startsWith(LATER) && text.endsWith(")");
/** 「이름: 값」 줄이나 표 한 줄을 { name, value }로. 이름표가 없으면 name은 "". */
const labelled = (line) => {
  const cells = line.trim().startsWith("|") ? line.split("|").map(plain).filter(Boolean) : null;
  if (cells) return { name: cells[0] || "", value: cells.length === 2 ? cells[1] : "" };
  const found = !isLater(plain(line)) && /^([^:：]{1,30})[:：]\s*(.+)$/.exec(plain(line));
  return found ? { name: found[1], value: found[2] } : { name: "", value: plain(line) };
};

/**
 * 내용 대신 「(추후 작성)」만 둔 항목들. 장소·연락처처럼 아직 모르는 값 한 칸은 세지 않는다.
 * 항목 전체가 자리뿐인 것과, 앞으로의 조치·대책을 이름표만 달고 비운 것(「재발 방지 계획: (추후 안내)」; fix3323a~c에서 세 번 다 이 꼴로 나갔다)을 본다.
 */
export const blankSections = (content) => {
  const lines = String(content || "").split("\n");
  return lines.flatMap((line, i) => {
    if (!HEADING.test(line)) {
      const { name, value } = labelled(line);
      return isPlanName(name) && isLater(value) ? [name.trim().slice(0, 40)] : [];
    }
    const next = lines.findIndex((one, j) => j > i && (HEADING.test(one) || /^\s*-{3,}\s*$/.test(one)));
    const body = lines.slice(i + 1, next < 0 ? undefined : next).filter((one) => plain(one));
    const blank = body.length && body.every((one) => isLater(isPlanName(line) ? labelled(one).value : plain(one)));
    return blank ? [line.replace(/^\s*#+\s*/, "").trim().slice(0, 40)] : [];
  });
};

const NEXT = "다음";
const AHEAD = "앞으로";
const TO_COME = "향후";
const isAhead = (text) => text.includes(NEXT) || text.includes(AHEAD) || text.includes(TO_COME);
const MINUTES = "회의록";
const REPORT = "경위서";
const SETTLED = "정산서";
/** 시험지의 시험 시간·일시는 학생에게 나중에 알릴 값이 아니라 교사가 인쇄하기 전에 적을 자리다(2026-12-28 fix3347a·b tc-test-items). */
const isExam = (title) => docKindOf(title) === "exam";
const isRecord = (title) => title.includes(MINUTES) || title.includes(REPORT) || title.includes(SETTLED);
const SIGN = "결재";
const CHECKED_BY = "확인자";
const WRITER = "작성자";
const signs = (name) => name.includes(SIGN) || name.includes(CHECKED_BY) || name.includes(WRITER);
const TO_WRITE = "(기입 필요)";

/**
 * 「(추후 안내)」는 읽는 사람에게 나중에 알려 줄 값의 자리다. 2026-12-28 teacher 24차에서 다른 데에도 붙었다:
 * 다 쓴 문장 끝(「…관련 부서에 보고함. (추후 안내)」)에서는 빼고, 이미 끝난 회의의 일시·장소와 결재 칸은 교사가 적을 자리로 바꾼다.
 */
export const withLaterInPlace = (title, content) => {
  const named = String(title || "");
  const past = isRecord(named) || isExam(named);
  let ahead = false;
  return String(content || "")
    .split("\n")
    .map((line) => {
      if (HEADING.test(line)) ahead = isAhead(line);
      const { name, value } = labelled(line);
      if (name && isLater(value) && (signs(name) || (past && !ahead && !isAhead(name) && !isPlanName(name)))) {
        const at = line.lastIndexOf(LATER);
        return `${line.slice(0, at)}${TO_WRITE}${line.slice(line.indexOf(")", at) + 1)}`;
      }
      const at = line.lastIndexOf(LATER);
      return at > 0 && plain(line.slice(0, at)) && line.trimEnd().endsWith(")") && line.slice(0, at).trimEnd().endsWith(".") ? line.slice(0, at).trimEnd() : line;
    })
    .join("\n");
};

const TEACHER = "선생님";
const SIGNED = "드림";
const PRESENTED = "올림";
/** 스스로 쓴 글에 자기를 「○○ 선생님」이라 적었다(24차 tw-settle·tc-doc-pick의 작성자·요청자, 편지 끝의 「선생님 드림」). 줄 끝의 것만 이름으로 줄인다. */
export const withoutOwnTitle = (content, name) => {
  const own = String(name || "").trim();
  if (!own) return String(content || "");
  const called = `${own} ${TEACHER}`;
  return String(content || "")
    .split("\n")
    .map((line) => {
      const at = line.lastIndexOf(called);
      const rest = at < 0 ? "" : line.slice(at + called.length);
      const tail = rest.replace(/[\s*|]/g, "");
      return at < 0 || (tail && tail !== SIGNED && tail !== PRESENTED) ? line : `${line.slice(0, at)}${own}${rest}`;
    })
    .join("\n");
};
