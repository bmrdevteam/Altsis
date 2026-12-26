/**
 * 차시 묶음(「2차시 프로젝트 수업안」) 문서에 어느 차시의 계획이 들어 있는지 센다. No domain imports.
 * 제목이나 표의 줄이 「1차시」로 시작하면 그 차시의 계획이 있는 것으로 본다. 다른 차시 줄 안에서 이름만 말한 것
 * (「2차시 (1차시: 아이디어 스케치)」)은 세지 않는다(#2895).
 */
const LESSON = "차시";
const LEAD_RE = /^(?:#{1,6}\s+|\|)[\s*_]*(?:\p{L}\s?)?(\d{1,2})(?:\s*[~∼–-]\s*(\d{1,2}))?\s*/u;

/** @returns {Set<number>} */
export const lessonsIn = (content) => {
  const found = new Set();
  for (const line of String(content || "").split("\n")) {
    const lead = LEAD_RE.exec(line.trim());
    if (!lead || !line.trim().slice(lead[0].length).startsWith(LESSON)) continue;
    const from = Number(lead[1]);
    for (let n = from; n <= Number(lead[2] || from) && n < from + 40; n += 1) found.add(n);
  }
  return found;
};

/** 1차시부터 total차시까지 가운데 계획이 없는 차시. */
export const missingLessons = (content, total) => {
  const found = lessonsIn(content);
  return Array.from({ length: total }, (_, i) => i + 1).filter((n) => !found.has(n));
};
