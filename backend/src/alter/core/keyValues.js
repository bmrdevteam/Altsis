/**
 * 시험지 문서의 정답 번호가 가리키는 보기와, 함께 적은 정답 값이 같은가. No domain imports.
 * 보기 순서를 섞고 정답 번호를 옮기다 어긋났다: 보기 ③이 4인데 정답표는 「④ (4) … x=4」였다(2026-12-26 tc-test-partial).
 * 값은 번호 바로 뒤의 글과 풀이의 마지막 「=」 뒤에서 읽고, 다른 보기 하나와 글자가 똑같을 때만 어긋난 것으로 본다.
 */
const MARKS = /[①-⑨]/g;
const NUMBERED = /^[\s#*|>-]*(\d{1,2})[^\d]/;
const MIN_OPTIONS = 3;

// 보기를 「(1) lettuce  (2) carrots」로 적은 시험지도 같은 눈으로 본다(2026-12-26 tc-test-pair)
const CIRCLED = "①②③④⑤⑥⑦⑧⑨";
const circled = (text) => {
  const said = String(text || "");
  return /[①-⑨]/.test(said) ? said : said.replace(/\(([1-9])\)(?=\s)/g, (all, digit) => CIRCLED[digit - 1]); // 「④ (4)」의 괄호는 값이다
};

const plain = (text) => String(text || "").replace(/[\s*_`()（）]/g, "").replace(/[.,;:]+$/, "");
const optionsIn = (line) => [...line.matchAll(/([①-⑨])([^①-⑨|]*)/g)].map(([, mark, text]) => [mark, plain(text)]);

const statedValues = (line) => {
  const cells = line.split("|");
  const after = cells.map((cell) => cell.split(/[①-⑨]/)[1]).find((text) => text !== undefined);
  const solved = cells.filter((cell) => cell.includes("=")).at(-1);
  return [after, solved && solved.split("=").at(-1)].map(plain).filter(Boolean);
};

/** @returns {string[]} 어긋난 곳을 말하는 글 */
export const wrongKeys = (content) => {
  const options = new Map();
  const twice = new Set(); // A형·B형처럼 같은 번호의 보기가 둘이면 어느 것의 정답인지 모른다
  const keys = [];
  let current = 0;
  for (const line of circled(content).split("\n")) {
    const numbered = line.match(NUMBERED);
    if (numbered) current = Number(numbered[1]);
    const marks = line.match(MARKS) || [];
    if (!current || !marks.length) continue;
    if (marks.length === 1 && numbered) keys.push({ number: current, mark: marks[0], line });
    else if (marks.length > 1 || plain(line).startsWith(marks[0])) {
      const known = options.get(current) || new Map();
      for (const [mark, text] of optionsIn(line)) {
        if (known.has(mark) && known.get(mark) !== text) twice.add(current);
        known.set(mark, text);
      }
      options.set(current, known);
    }
  }
  const wrong = keys.flatMap(({ number, mark, line }) => {
    const known = options.get(number);
    if (!known || known.size < MIN_OPTIONS || twice.has(number) || !known.has(mark)) return [];
    for (const value of statedValues(line)) {
      if (value === known.get(mark)) return [];
      const same = [...known].filter(([, text]) => text === value);
      if (same.length === 1) return [`${number}번 정답 번호 ${mark}(보기 글: ${known.get(mark)}), 정답 값 ${value}(보기 번호: ${same[0][0]})`];
    }
    return [];
  });
  return [...new Set(wrong)];
};
