/**
 * 사용자가 수로 정한 모양(세 줄로·세 문장으로·1, 2, 3 단계로·A, B, C 칸으로·한 집에 5권)과 쓴 글을 견준다. No domain imports.
 * 모델은 제 글의 줄·문장·칸을 세지 못해, 「세 줄로」에 네 줄, 「1, 2, 3 단계로」에 두 단계, 칸 셋에 넷을 내고 맞췄다고 답했다
 * (2026-12-28 chain2 ch-08b·ch-10b·ch-20d). 어느 부분의 수인지 문서에서 찾지 못하면 판단하지 않는다(틀린 되돌림보다 낫다).
 */
const NUMERALS = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
const MAX = 20;
const LINE = "줄";
const SENTENCE = "문장";
const STEP = "단계";
const BOX = "칸";
const TO = "로";
const TO_AFTER_FINAL = "으로";
const EACH = "마다";
const DIVIDE = "나누";
const DIVIDED = "나눠";
const AND = "고";
const PARTICLES = new Set("은는을를만도");

/** 「세」·「3」 → 수. 아니면 0 */
export const countOf = (word) => {
  const n = /^\d{1,2}$/.test(word || "") ? Number(word) : (Object.hasOwn(NUMERALS, word || "") && NUMERALS[word]) || 0;
  return n <= MAX ? n : 0;
};
const isTo = (word, unit) => word === unit + TO || word === unit + TO_AFTER_FINAL;
const unitTo = (word) => [LINE, SENTENCE, STEP].find((unit) => isTo(word, unit)) || "";
const withoutParticle = (word) => (word.length > 1 && PARTICLES.has(word.slice(-1)) ? word.slice(0, -1) : "");

/**
 * 「사유를 딱 세 문장으로」 → { target: ["사유"], unit: "문장", n: 3 }. 대상은 수 앞에서 조사로 끝난 낱말과 그 바로 앞 낱말 하나다.
 * 「문항마다 한 줄로」는 전체의 수가 아니라 뺀다.
 */
export const askedShapes = (request) =>
  String(request || "").split(/[.!?\n]+/).flatMap((sentence) => {
    const words = sentence.replace(/(\d)(?=\p{L})/gu, "$1 ").split(/[\s,·]+/).filter(Boolean);
    return words.flatMap((word, i) => {
      const unit = unitTo(word);
      const n = unit ? countOf(words[i - 1]) : 0;
      if (!n) return [];
      const at = words.slice(0, i - 1).findLastIndex((one) => withoutParticle(one));
      const between = at < 0 ? [] : words.slice(at + 1, i - 1);
      if (at < 0 || between.some((one) => one.length > 1 || one === EACH) || words.slice(0, i).some((one) => one.endsWith(EACH))) return [];
      const before = words[at - 1];
      return [{ target: [...(before && before.length > 1 && !before.endsWith(AND) && !withoutParticle(before) && /^\p{L}+$/u.test(before) ? [before] : []), withoutParticle(words[at])], unit, n }];
    });
  });

const plain = (line) => line.replace(/[*_`#]/g, "").trim();
const MARK = /^\s*(?:[-*•]\s+|\d+[.)]\s*|\p{L}[.)]\s+|\(\d+\)\s*|[①-⑩]\s*)/u;
const bare = (line) => plain(line).replace(MARK, "").trim();
const NUMBERED = /^\s*(?:[-*]\s+)?(?:\*\*)?(?:\d+[.)]|\(\d+\)|[①-⑩])/;
const isTable = (line) => line.trim().startsWith("|");
const depthOf = (line) => line.match(/^\s*/)[0].length;
/** 제목 줄의 깊이. 「## 신청 방법」·「**신청 방법**」·기안문의 「2. 신청 사유」. 제목이 아니면 0 */
const headingLevel = (line, next = "") => {
  const marks = line.match(/^(#{1,6})\s/);
  if (marks) return marks[1].length;
  if (/^\*\*[^*]+\*\*:?\s*$/.test(line)) return 7;
  return /^\d+\.\s/.test(line) && line.length <= 40 && depthOf(next) > 0 && next.trim() ? 8 : 0;
};
const names = (text, target) => {
  const flat = text.replace(/\s/g, "");
  return target.every((word) => flat.includes(word));
};

/** 대상 부분의 줄들. 「신청 사유」 제목 아래이거나 「- 신청 방법:」 줄과 그 아래. 이름표가 여럿이면(안건마다 「논의:」) 그 줄들. 못 찾으면 [] */
const partOf = (content, target) => {
  const lines = String(content || "").split("\n");
  const levels = lines.map((line, i) => headingLevel(line, lines[i + 1]));
  const heads = lines.flatMap((line, i) => (levels[i] && names(bare(line), target) ? [i] : []));
  if (heads.length === 1) {
    const [at] = heads;
    const end = lines.findIndex((line, i) => i > at && ((levels[i] && levels[i] <= levels[at]) || (levels[at] === 8 && /^\d+\.\s/.test(line)) || /^\s*-{3,}\s*$/.test(line)));
    return lines.slice(at + 1, end < 0 ? undefined : end).filter((line, i) => line.trim() && !levels[at + 1 + i]);
  }
  if (heads.length) return [];
  const labelled = (line, want) => {
    const colon = bare(line).indexOf(":");
    return colon > 0 && colon <= 20 && !isTable(line) && names(bare(line).slice(0, colon), want);
  };
  const found = [target, target.slice(0, 1)].map((want) => lines.flatMap((line, i) => (labelled(line, want) ? [i] : []))).find((list) => list.length) || [];
  return found.flatMap((at) => {
    const under = [];
    for (let i = at + 1; i < lines.length && (depthOf(lines[i]) > depthOf(lines[at]) || (NUMBERED.test(lines[i]) && !levels[i])); i += 1) under.push(lines[i]);
    const own = bare(lines[at]).slice(bare(lines[at]).indexOf(":") + 1).trim();
    return [...(own ? [own] : []), ...under];
  });
};

const ENDS = /\p{L}[)"'”’」]*[.!?](?=\s|$|["'”’」)])/gu;
const sentencesIn = (lines) => lines.reduce((sum, line) => sum + Math.max(1, (bare(line).match(ENDS) || []).length), 0);
const realCount = (lines, unit) => {
  if (!lines.length || lines.some(isTable)) return 0;
  if (unit === STEP) return lines.filter((line) => NUMBERED.test(line)).length;
  return unit === SENTENCE ? sentencesIn(lines) : lines.length;
};

/** 줄·문장·단계 수를 정했는데 그 부분의 수가 다른 것. 긴 한 줄은 화면에서 여러 줄이 되니 줄은 넘칠 때만 본다. */
export const wrongShapes = ({ request, after }) =>
  askedShapes(request).flatMap(({ target, unit, n }) => {
    const real = realCount(partOf(after, target), unit);
    if (!real || real === n || (unit === LINE && real < n)) return [];
    return [`「${target.join(" ")}」 부탁한 수 ${n}${unit}, 쓴 글 ${real}${unit}(없는 사실을 더하지 말고 있는 내용을 합치거나 나눠 맞춤)`];
  });

/** 「미지수 정하기, 식 세우기, 답 확인 칸으로 나눠서」 → 세 이름. 이름을 늘어놓지 않았으면 [] */
export const askedBoxes = (request) => {
  for (const sentence of String(request || "").split(/[.!?\n]+/)) {
    const tail = [DIVIDED, DIVIDE].map((word) => sentence.indexOf(word)).find((at) => at > 0) ?? -1;
    const said = tail < 0 ? "" : sentence.slice(0, tail).trim();
    const end = [BOX, STEP].map((unit) => ` ${unit}${unit === BOX ? TO_AFTER_FINAL : TO}`).find((one) => said.endsWith(one));
    if (!end) continue;
    const list = said.slice(0, -end.length).split(",").map((one) => one.trim());
    if (list.length >= 3 && list.every((one) => one.length >= 2 && one.length <= 14 && !countOf(one))) return list;
  }
  return [];
};
/** 번호를 지운 줄머리 꼴. 같은 꼴의 줄이 나란한 칸이다: 「**(1) 미지수 정하기**」 → 「**(0)」 */
const headShape = (line) => (line.match(/^[\s#*\-(]*(?:\d+|[①-⑩])[.):]*/) || [""])[0].replace(/\d+|[①-⑩]/, "0");

/** 이름을 늘어놓은 칸 말고 더 만든 칸. 문항마다 되풀이될 때만 본다. */
export const extraBoxes = ({ request, after }) => {
  const boxes = askedBoxes(request);
  if (!boxes.length) return [];
  const lines = String(after || "").split("\n");
  const isFirst = (line) => names(bare(line).replace(/:.*$/, ""), boxes[0].split(" "));
  const shapes = lines.filter((line) => headShape(line) && isFirst(line)).map(headShape);
  const shape = shapes.find((one) => shapes.filter((other) => other === one).length >= 2); // 문항마다 되풀이된 꼴
  if (!shape) return [];
  const heads = lines.filter((line) => headShape(line) === shape).map((line) => bare(line).replace(/:.*$/, ""));
  const isAsked = (head) => boxes.some((box) => names(head, box.split(" ")));
  const groups = heads.filter((head) => names(head, boxes[0].split(" "))).length;
  if (!boxes.every((box) => heads.some((head) => names(head, box.split(" "))))) return [];
  const extra = [...new Set(heads.filter((head) => !isAsked(head)))].filter((head) => heads.filter((one) => one === head).length >= groups);
  return extra.length ? [`부탁한 칸은 ${boxes.join("·")} ${boxes.length}개인데 「${extra.join("」·「")}」 칸이 더 있음(그 칸을 빼고 쓸 자리는 부탁한 칸 안에)`] : [];
};
