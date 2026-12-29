/**
 * 「공백 포함 N자, 공백 제외 M자」라고 말한 수를 코드가 다시 센다(#2980). No domain imports.
 *
 * 번호와 줄바꿈을 빼고 세라고 안내해도 모델이 짠 셈 코드는 줄바꿈을 함께 세기도 했다(123자, 실제 121자). 어느 글의 수인지는
 * 함부로 짐작하지 않는다: ① 답에 다시 적은 목록이 하나뿐이고 말한 수가 그 목록의 수와 가까우면(127자, 실제 136자) 그 목록을 센다.
 * 이름표 바로 아래 글을 두고 「(약 250자)」라고 했으면(실제 191자) 그 글을 세어 열 자 단위로 적는다.
 * ② 아니면 바르게 센 묶음이 없고, 번호나 줄바꿈까지 넣어 센 값과 꼭 같은 묶음이 있을 때만 바꾼다.
 */
const WITH_SPACE = "공백 포함";
const NO_SPACE = "공백 제외";
const CHARS = "자";
const REACH = 8;
const MAX_LINES = 12;
const NEAR = 0.15;
const MARKER = /^\s*(?:\d+[.)]\s+|[-*•]\s+|[①-⑳]\s*)/;
const SKIP = /^\s*(?:#|\||>|-{3,}\s*$)/;

const bare = (text) => text.replace(/\*\*|`/g, "").trim();
const size = (text, spaces) => (spaces ? text : text.replace(/\s/g, "")).length;

/** 빈 줄·제목·표로 나뉜 글 묶음. */
const blocksIn = (text) => {
  const blocks = [[]];
  for (const line of String(text || "").split("\n")) {
    if (!line.trim() || SKIP.test(line)) blocks.push([]);
    else blocks[blocks.length - 1].push(line);
  }
  return blocks.filter((block) => block.length && block.length <= MAX_LINES);
};

/** 한 묶음을 바르게 센 수와, 번호·줄바꿈을 넣어 센 수들. */
const countsOf = (block, spaces) => {
  const markers = block.map((line) => line.match(MARKER)?.[0].trimStart() || "");
  const right = block.reduce((sum, line) => sum + size(bare(line.replace(MARKER, "")), spaces), 0);
  const marks = markers.reduce((sum, one) => sum + size(one, spaces), 0);
  const breaks = [0, block.length - 1, block.length];
  return { right, wrong: breaks.flatMap((n) => [right + n, right + n + marks]).filter((n) => n !== right) };
};

const LINES_SHOWN = 6;
/**
 * 문서에 새로 넣은 글을 세어 알리는 한 줄. 제목·표·번호·꾸밈 부호·줄바꿈은 세지 않는다. 셀 글이 없으면 "".
 * 덧붙인 세 줄을 세려고 모델이 코드를 따로 돌렸다(2026-12-27 fix3141a tc-doc-append: 셈 두 번에 그 턴 15.9 Alt).
 * @param {string[]} added 새로 넣은 글들
 */
export const addedCountLine = (added) => {
  const lines = blocksIn(added.map((text) => String(text || "").replace(/^\s*>\s?/gm, "")).join("\n\n")).flat();
  if (!lines.length) return "";
  const total = (spaces) => countsOf(lines, spaces).right;
  const each = lines.length > 1 && lines.length <= LINES_SHOWN ? ` 줄마다 공백 포함 ${lines.map((line) => `${countsOf([line], true).right}자`).join(", ")}.` : "";
  return `넣은 글의 글자 수(제목·표·번호·줄바꿈 빼고 셈): ${WITH_SPACE} ${total(true)}자, ${NO_SPACE} ${total(false)}자.${each} 다시 세지 말고 이 수를 답에 쓰세요. 부탁한 분량을 넘었으면 그 줄만 edit_document로 줄이세요.`;
};

/** 고치던 문서의 본문을 세어 알리는 한 줄(제목·표 빼고). 셀 글이 없으면 "". */
export const docCountLine = (content) => {
  const blocks = blocksIn(content);
  if (!blocks.length) return "";
  const total = (spaces) => blocks.reduce((sum, block) => sum + countsOf(block, spaces).right, 0);
  return `지금 문서의 본문(제목·표·번호·줄바꿈 빼고 셈)은 ${WITH_SPACE} ${total(true)}자, ${NO_SPACE} ${total(false)}자입니다. 본문을 고치지 않는 턴이면 다시 세지 말고 이 두 수를 답에 쓰세요.`;
};

/** 글에 목록(두 줄 이상)이 하나뿐이면 그 목록. 글자 수를 적은 목록은 뺀다. */
const onlyList = (text) => {
  const lists = blocksIn(text).filter((block) => block.length > 1 && block.every((line) => MARKER.test(line)) && !block.some((line) => line.includes(WITH_SPACE) || line.includes(NO_SPACE)));
  return lists.length === 1 ? lists[0] : null;
};

/** 이름표 바로 뒤에 말한 수의 자리. */
const statedAfter = (text, label) => {
  const found = [];
  for (let at = text.indexOf(label); at >= 0; at = text.indexOf(label, at + label.length)) {
    const from = at + label.length;
    const m = text.slice(from, from + REACH + 8).match(/^\D{0,8}?(\d[\d,]*)\s*(\S)/);
    if (m && m[2] === CHARS) found.push({ at: from + m[0].indexOf(m[1]), said: m[1] });
  }
  return found;
};

const ABOUT_WORD = "약 ";
const ABOUT_END = "자)";
/** 이름표 줄 끝의 꾸밈: 「**문자용 요약 (약 85자)**」를 놓쳤다(2026-12-28 office33 of-notice-pack, 실제 113자). 마침표로 끝난 「문자입니다(약 70자).」(실제 79자)도 놓쳤다(2026-12-29 ch-10d). */
const LINE_END = /[\s*:.]+$/;
/** 이름표 아래 글이 끝나는 줄: 가로줄, 제목, 다음 이름표. */
const NEXT_PART = /^\s*(?:-{3,}\s*$|#|\*\*)/;
const roughly = (real, said) => Math.abs(real - said) <= real * 0.1;
/**
 * 이름표 아래 글을 센 수. 말한 수가 맞거나 셀 수 없으면 0, 어디까지가 그 글인지 모르면 null.
 * 세 문단 234자를 「약 130자」라 했는데 첫 문단만 견주어 지나쳤다(2026-12-29 ch-25a). 끝이 그어지지 않은 여러 문단에는 덧붙인 말이 섞일 수 있다.
 */
const sizeBelow = (lines, said) => {
  const start = lines.findIndex((line) => line.trim());
  const rest = start < 0 ? [] : lines.slice(start);
  const stop = rest.findIndex((line) => NEXT_PART.test(line));
  const body = (stop < 0 ? rest : rest.slice(0, stop)).filter((line) => line.trim());
  if (!body.length || SKIP.test(body[0]) || MARKER.test(body[0])) return 0;
  let sum = 0;
  const sums = body.map((line) => (sum += size(bare(line), true)));
  if (sum < 30) return 0;
  if (stop >= 0 || body.length === 1) return roughly(sum, said) ? 0 : sum;
  return sums.some((one) => roughly(one, said)) ? 0 : null;
};
const dropAbout = (line, open, at, end) => {
  const word = line.slice(open + 1, at).trim();
  return word.endsWith(",") ? `${line.slice(0, open + 1)}${word.slice(0, -1)}${line.slice(end + 1)}` : `${line.slice(0, open).trimEnd()}${line.slice(end + ABOUT_END.length)}`;
};
/** 「**이름** (약 250자)」·「(공백 포함 약 95자):」·「(수정, 약 110자)」 줄 아래 글의 어림수. 열에 하나 넘게 다르면 다시 센 수로 바꾸고, 셀 자리를 모르면 그 수를 뺀다(2026-12-26 teacher tc-record-thin). */
const fixAbout = (text) => {
  const lines = text.split("\n");
  return lines.map((line, i) => {
    const open = line.lastIndexOf("(");
    const at = line.indexOf(ABOUT_WORD, open);
    const end = line.indexOf(ABOUT_END, at);
    const said = Number(line.slice(at + ABOUT_WORD.length, end).replace(/,/g, ""));
    if (open < 0 || at < 0 || end < 0 || line.slice(open, at).includes(NO_SPACE) || !line.replace(LINE_END, "").endsWith(ABOUT_END) || !said) return line;
    const real = sizeBelow(lines.slice(i + 1), said);
    if (real === 0) return line;
    return real === null ? dropAbout(line, open, at, end) : `${line.slice(0, at + ABOUT_WORD.length)}${Math.round(real / 10) * 10}${line.slice(end)}`;
  }).join("\n");
};

const SHORT_BY = 0.92;
/**
 * 답 첫머리에 「(공백 포함 약 400자)」라고 하고 그 아래 글이 다 합쳐도 그보다 적으면(실제 225자) 센 수로 바꾼다(2026-12-28 chain1 ch-25a).
 * 아래 글에는 덧붙인 말이 섞일 수 있어, 모두 더해도 모자랄 때만 고친다.
 */
const fixLead = (text) => {
  const stated = statedAfter(text, WITH_SPACE);
  if (stated.length !== 1 || !text.slice(0, stated[0].at).endsWith(ABOUT_WORD)) return text;
  const lineEnd = text.indexOf("\n", stated[0].at);
  const total = lineEnd < 0 ? 0 : blocksIn(text.slice(lineEnd)).reduce((sum, block) => sum + countsOf(block, true).right, 0);
  if (total < 30 || total >= Number(stated[0].said.replace(/,/g, "")) * SHORT_BY) return text;
  return `${text.slice(0, stated[0].at)}${Math.round(total / 10) * 10}${text.slice(stated[0].at + stated[0].said.length)}`;
};

const TOPIC = "은 ";
const READ_ALOUD = "읽으면";
const CHARS_PER_MINUTE = 300;
/** 읽는 시간: 반 분 단위. */
const readingTime = (chars) => {
  const halves = Math.max(1, Math.round((chars / CHARS_PER_MINUTE) * 2));
  return `${halves > 1 ? `${Math.floor(halves / 2)}분` : ""}${halves % 2 ? `${halves > 1 ? " " : ""}30초` : ""}`;
};
/**
 * 답에 쓴 글 아래의 「이 글은 약 1,100자로, 소리 내어 읽으면 4분 안팎입니다」(실제 690자). 저장된 답에서 셋 중 둘이 부풀려져 있었다
 * (2026-12-29 ch-04d·25a). 위의 글을 모두 더해도 모자랄 때만 그 문장을 센 수로 다시 쓴다. 첫 줄은 글을 건네는 말이면 뺀다.
 */
const fixBelow = (text) => {
  const lines = text.split("\n");
  return lines.map((line, i) => {
    const at = line.indexOf(ABOUT_WORD);
    const m = line.slice(at + ABOUT_WORD.length).match(/^(\d[\d,]*)\s*(\S)/);
    if (at < TOPIC.length || at > REACH || !m || m[2] !== CHARS || !line.slice(0, at).endsWith(TOPIC)) return line;
    const above = lines.slice(0, i).filter((one) => one.trim() && !NEXT_PART.test(one)).map((one) => size(bare(one), true));
    const total = above.reduce((sum, one) => sum + one, 0);
    if (above.length < 2 || total < 60 || Number(m[1].replace(/,/g, "")) <= total * 1.1) return line;
    const real = above[0] < 90 ? total - above[0] : total;
    const end = line.search(/[.](?:\s|\)|$)/);
    if (end < at) return line;
    const read = line.slice(at, end).includes(READ_ALOUD) ? `로, 소리 내어 ${READ_ALOUD} ${readingTime(real)}쯤 걸립니다` : "입니다";
    return `${line.slice(0, at + ABOUT_WORD.length)}${(Math.round(real / 10) * 10).toLocaleString("en-US")}${CHARS}${read}${line.slice(end)}`;
  }).join("\n");
};

/** @param {string} text 고칠 글 @param {string[]} sources 센 글이 들었을 수 있는 글들(기본은 그 글) @returns {string} */
export const fixCharCounts = (text, sources = [text]) => {
  let out = fixAbout(String(text || ""));
  if (sources.filter((one) => String(one || "").trim()).length < 2) out = fixBelow(fixLead(out));
  if (!out.includes(WITH_SPACE) && !out.includes(NO_SPACE)) return out;
  const blocks = sources.flatMap(blocksIn);
  const list = onlyList(out);
  for (const [label, spaces] of [[WITH_SPACE, true], [NO_SPACE, false]]) {
    const counts = blocks.map((block) => countsOf(block, spaces));
    for (const { at, said } of statedAfter(out, label).reverse()) {
      const n = Number(said.replace(/,/g, ""));
      const near = list ? countsOf(list, spaces).right : 0;
      if (near === n) continue;
      const mine = near && Math.abs(near - n) <= near * NEAR;
      if (!mine && counts.some((one) => one.right === n)) continue;
      const real = new Set(mine ? [near] : counts.filter((one) => one.wrong.includes(n)).map((one) => one.right));
      if (real.size === 1) out = `${out.slice(0, at)}${[...real][0]}${out.slice(at + said.length)}`;
    }
  }
  return out;
};
