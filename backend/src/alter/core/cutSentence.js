/**
 * 지운 주소 자리에 남은 문장 다듬기(#2443).
 * 바깥 주소를 지우면(#968) 「예를 들어 https://… 처럼 입력합니다」가 「예를 들어 처럼 입력합니다」로 끊겼다.
 * 지운 자리 바로 뒤가 조사(처럼·을·로…)이거나 글자가 붙어 있으면 그 주소가 문장의 한 부분이었으므로 그 문장을 통째로 뺀다.
 * 뒤가 비었거나 다른 말이면(「공식 사이트: https://…」) 자리 표시만 지운다.
 */
export const CUT = "\u0000";

const PARTICLES = new Set(["처럼", "같이", "과", "와", "을", "를", "은", "는", "이", "가", "로", "으로", "에", "에서", "의", "등", "이나", "나", "같은", "에서는", "로는", "으로는"]);
const SENTENCE_END = new Set([".", "!", "?", "。"]);
const CLOSERS = new Set(["*", "_", ")", "」", "』", "\"", "'", "”", "’"]);

const isHangul = (ch) => !!ch && ch >= "가" && ch <= "힣";
const hangulRun = (text) => {
  let end = 0;
  while (end < text.length && isHangul(text[end])) end += 1;
  return text.slice(0, end);
};

/** 지운 자리 뒤 글이 주소에 기대던 말인가 */
const leansOnCut = (after) => {
  if (isHangul(after[0])) return true; // 「…로」「…처럼」처럼 붙어 있던 조사
  const word = hangulRun(after.trimStart());
  return PARTICLES.has(word);
};

/** 한 줄을 문장으로 나눈다(마침표 뒤 빈칸에서). */
const sentencesOf = (line) => {
  const out = [];
  let start = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (!SENTENCE_END.has(line[i])) continue;
    let end = i + 1;
    while (end < line.length && CLOSERS.has(line[end])) end += 1; // 「다.**」처럼 닫는 표시까지 한 문장
    if (end === line.length || line[end] === " ") {
      out.push(line.slice(start, end));
      start = end;
      i = end - 1;
    }
  }
  if (start < line.length) out.push(line.slice(start));
  return out;
};

const brokenByCut = (sentence) => sentence.split(CUT).slice(1).some(leansOnCut);

/** CUT 자리가 있는 문장 가운데 주소에 기대던 것은 빼고, 나머지는 자리 표시만 지운다. */
export const dropCutSentences = (text) =>
  String(text)
    .split("\n")
    .map((line) => {
      if (!line.includes(CUT)) return line;
      const kept = sentencesOf(line).filter((sentence) => !brokenByCut(sentence));
      return kept.join("").split(CUT).join("");
    })
    .join("\n");
