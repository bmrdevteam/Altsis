/**
 * 「공백 포함 90자 이내」처럼 넘으면 안 되는 글자 수. 모델은 제 글의 글자 수를 세지 못해 110자를 쓰고 「89자입니다」라고 했다(2027-01-01 비교 측정).
 * 문자 창이나 입력 칸에 붙일 글이라 조금만 넘어도 잘린다. 글자 수는 여기서 세고, 넘으면 다시 쓰게 하며, 답에는 센 수를 적는다.
 * 「600자쯤」처럼 어림한 분량은 docLength.js가 본다. No domain imports.
 */
const COUNT = /(?<![\d,.])(\d[\d,]*)(\s*)(\p{L})([^\n]{0,8})/gu;
const CHARS = "자";
const WITHIN = "이내";
const AT_MOST = "이하";
const INSIDE = "안으로";
const NOT_OVER = "넘";
const isBound = (after) => [WITHIN, AT_MOST, INSIDE, NOT_OVER].some((word) => after.includes(word));
/** 글 전체가 아니라 한 부분의 길이를 말한 것. 줄·제목마다, 사람마다 정한 수는 여기서 재지 않는다. */
const LINE = "줄";
const TITLE = "제목";
const EACH = "마다";
const APIECE = "씩";
const isPart = (clause, after) => [LINE, TITLE, EACH].some((word) => clause.includes(word)) || after.includes(APIECE);
const TEXT = "문자";
const SPACELESS = "공백 제외";
const CLAUSE = /[.,\n]/;
/** 부탁한 글인지 어림하는 몫. 이보다 길면 함께 부탁한 다른 글(안내문)이다. 칸이 나뉜 글은 한 칸의 한도일 수 있어 아래 몫으로 좁게 본다. */
const FAR = 3;
/** 앞 문서가 이 안에 들었으면 그 글에 정한 한도다. 고치는 턴에도 이어진다. */
const KEPT = 1.3;

const plain = (value) => Number(String(value).replace(/,/g, ""));

const squash = (text) => String(text || "").replace(/[^\p{L}\p{N}]+/gu, "");

/** 말에 나온 한도들. clause: 그 수 바로 앞의 말, boxed: 「모임 소개(400자 이내)」처럼 괄호 안에 적었다 */
const limitsIn = (said) => {
  const text = String(said || "");
  return [...text.matchAll(COUNT)]
    .filter((m) => m[3] === CHARS && isBound(m[4]))
    .map((m) => ({ max: plain(m[1]), clause: text.slice(0, m.index).split(CLAUSE).at(-1), after: m[4], spaceless: text.includes(SPACELESS) }))
    .map((one) => ({ ...one, boxed: one.clause.lastIndexOf("(") > one.clause.lastIndexOf(")") }));
};

/** 칸마다 글자 수를 적어 주었는가(「신청 사유(공백 포함 500자 이내)」). 양식의 꼴을 교사가 말로 준 것이다. */
export const tellsBoxes = (said) => limitsIn(said).some((one) => one.boxed);

/** 글 전체가 넘으면 안 되는 글자 수. 하나로 정해지지 않으면 null. */
export const charLimit = (said) => {
  const whole = limitsIn(said).filter((one) => !one.boxed && !isPart(one.clause, one.after));
  if (whole.length !== 1) return null;
  const [{ max, clause, spaceless }] = whole;
  return { max, sms: clause.includes(TEXT), spaceless };
};

/** 붙여 넣을 글의 글자 수: 맨 앞 제목 줄과 굵게 표시는 세지 않는다. */
export const pastedLength = (content, spaceless = false) => {
  const body = String(content || "").trim().replace(/^#[ \t][^\n]*\n+/, "").replace(/\*\*/g, "").trim();
  return [...(spaceless ? body.replace(/\s+/g, "") : body)].length;
};

/** 칸의 제목: 작은 제목이거나 굵게 쓴 한 줄(「**1. 모임 소개** (400자 이내)」) */
const HEADING = /^(?:#{2,4}[ \t]+|(?=\*\*[^*\n]+\*\*[^\n]{0,30}$))/m;
/** 제목으로 나눈 칸들. [{ name, body }] */
const sectionsOf = (content) =>
  String(content || "").split(HEADING).slice(1).map((part) => {
    const [head, ...rest] = part.split("\n");
    return { name: head.replace(/\([^)]*\)|\*/g, "").replace(/^\s*\d+[.)]\s*/, "").trim(), body: rest.join("\n") };
  });

/** 그 칸에 정한 한도(「신청 사유(500자 이내)」, 「신청 사유도 300자 이내로」). 신청서 전체에 대면 멀쩡한 글을 넘는다고 했다(2027-01-01 mixB34). */
const sectionLimit = (said, content) => {
  const sections = sectionsOf(content);
  const sized = limitsIn(said).flatMap((one) => {
    const section = sections.find(({ name }) => squash(name).length > 1 && squash(one.clause).includes(squash(name)));
    return section ? [{ name: section.name, max: one.max, real: pastedLength(section.body, one.spaceless) }] : [];
  });
  return sized.find((one) => one.real > one.max) || sized[0] || null;
};

/** 이 글에 정해 준 한도와 센 수 { max, real, name? }. 이 글의 한도가 아니면 null. heard: 앞에서 한 말, prior: 고치기 전 글 */
export const limitOf = ({ request = "", heard = "", prior = "", title = "", content = "" }) => {
  const inSection = sectionLimit(request, content) || (prior && !limitsIn(request).length ? sectionLimit(heard, content) : null);
  if (inSection) return inSection;
  const now = charLimit(request);
  const limit = now || (prior ? charLimit(heard) : null);
  if (!limit) return null;
  const size = (text) => pastedLength(text, limit.spaceless);
  const real = size(content);
  const shaped = HEADING.test(content) || /^\|/m.test(content);
  const mine = now ? (limit.sms ? String(title).includes(TEXT) || !shaped : real <= limit.max * (shaped ? KEPT : FAR)) : size(prior) <= limit.max * KEPT;
  return mine ? { max: limit.max, real } : null;
};

/** 다듬은 글이 그 때문에 한도를 넘었으면(날짜에 해를 덧붙임) 다듬기 전의 글. */
export const keepWithin = (before, after, about) => {
  const size = (draft) => limitOf({ ...about, title: draft.title, content: draft.content });
  const limit = size(after);
  return limit && limit.real > limit.max && size(before)?.real <= limit.max ? { ...after, content: before.content } : after;
};

/** 한도를 넘었으면 다시 쓰라는 말, 아니면 "". */
export const overLimitNote = (about) => {
  const limit = limitOf(about);
  if (!limit || limit.real <= limit.max) return "";
  return `${limit.name ? `「${limit.name}」 칸의 ` : ""}한도는 ${limit.max}자인데 프로그램이 센 글자 수는 ${limit.real}자라 ${limit.real - limit.max}자 넘습니다. 인사말과 되풀이한 말, 날짜의 해와 꾸미는 말부터 덜어 ${Math.floor(limit.max * 0.9)}자쯤으로 ${limit.name ? "그 칸만" : "글 전체를"} 다시 쓰세요. 날짜·시각·장소와 받는 사람이 할 일은 남깁니다.`;
};

/** 답이 말한 글자 수를 센 수로 맞추고, 아직 넘으면 그렇다고 밝힌다. */
export const statedLimit = (text, about) => {
  const limit = limitOf(about);
  if (!limit) return text;
  const fixed = String(text || "").replace(/(?<![\d,.])(\d[\d,]*)(\s*)(\p{L})/gu, (all, said, gap, unit) =>
    unit === CHARS && plain(said) !== limit.max && Math.abs(plain(said) - limit.real) <= limit.real / 2 ? `${limit.real}${gap}${unit}` : all,
  );
  return limit.real > limit.max ? `${fixed}\n\n${limit.name ? `「${limit.name}」 칸은` : "이 글은"} ${limit.real}자로, 말씀하신 ${limit.max}자를 넘습니다. 보내기 전에 줄여 주세요.` : fixed;
};

const QUOTED = /^>[ \t]?/;
const saysCount = (line) => [...line.matchAll(COUNT)].some((m) => m[3] === CHARS);
/** 답에 쓴 글의 글자 수. 인용 표시와 글자 수를 말한 줄은 붙여 넣을 글이 아니다. */
const sizeOf = (lines, spaceless) => pastedLength(lines.filter((line) => !saysCount(line)).map((line) => line.replace(QUOTED, "")).join("\n"), spaceless);
const isHead = (line) => HEADING.test(line);

/** 인용으로 쓴 글이 하나뿐이면 그 줄들 [from, to), 아니면 null. 그 뒤의 「고쳐 드리겠습니다」까지 세어 94자를 136자라고 했다(#2847 180묶음). */
const onlyQuote = (lines, from, to) => {
  const quoted = (at) => at >= from && at < to && QUOTED.test(lines[at]);
  const starts = lines.flatMap((line, at) => (quoted(at) && !quoted(at - 1) ? [at] : []));
  if (starts.length !== 1) return null;
  const end = lines.findIndex((line, at) => at > starts[0] && !quoted(at));
  return [starts[0], end < 0 ? lines.length : end];
};

/** 답에서 한도를 정해 준 글이 든 줄들 [from, to)와 그 가운데 글자를 셀 줄들 count. 칸 이름이 붙은 제목 아래이거나, 글 전체의 한도이고 인용으로 쓴 글이 하나뿐이거나 답이 한 문단일 때 그 글. */
const spanOf = (lines, one) => {
  const head = lines.findIndex((line) => {
    const name = isHead(line) ? squash(line.replace(/\([^)]*\)/g, "").replace(/^[#*\s]*\d+[.)]/, "")) : "";
    return name.length > 1 && squash(one.clause).includes(name);
  });
  if (head >= 0) {
    const next = lines.findIndex((line, at) => at > head && isHead(line));
    const to = next < 0 ? lines.length : next;
    return { name: lines[head].replace(/\([^)]*\)|[#*]/g, "").trim(), from: head, to, count: onlyQuote(lines, head + 1, to) || [head + 1, to] };
  }
  if (one.boxed || isPart(one.clause, one.after)) return null;
  const quote = onlyQuote(lines, 0, lines.length);
  if (quote) return { name: "", from: 0, to: lines.length, count: quote };
  const text = lines.join("\n").trim();
  return !text || text.endsWith("?") || /\n\s*\n/.test(text) || lines.some((line) => QUOTED.test(line)) ? null : { name: "", from: 0, to: lines.length, count: [0, lines.length] };
};

/**
 * 문서가 아니라 답 안에 쓴 글의 글자 수: 모델이 적은 수를 센 수로 바꾸고, 한도를 넘은 글을 알린다.
 * 약 150자인 신청 사유를 285자라고 적었다(2027-01-01 비교 측정).
 * @returns {{ text: string, over: Array<{ name: string, max: number, real: number }>, sizes: number[] }} sizes: 센 수들
 */
export const countedAnswer = (answer, said) => {
  const lines = String(answer || "").split("\n");
  const over = [];
  const sizes = [];
  const limits = limitsIn(said);
  const maxes = limits.map((one) => one.max);
  for (const one of limits) {
    const span = spanOf(lines, one);
    if (!span) continue;
    const real = sizeOf(lines.slice(...span.count), one.spaceless);
    if (!real) continue;
    sizes.push(real);
    if (real > one.max) over.push({ name: span.name, max: one.max, real });
    for (let at = span.from; at < span.to; at += 1) {
      lines[at] = lines[at].replace(/(?<![\d,.])(\d[\d,]*)(\s*)(\p{L})([^\n]{0,8})/gu, (all, n, gap, unit, after) => (unit === CHARS && !isBound(after) && !maxes.includes(plain(n)) ? `${real}${gap}${unit}${after}` : all));
    }
  }
  return { text: lines.join("\n"), over, sizes };
};

/** 한도를 넘은 글이 있으면 다시 쓰라는 말 */
export const overAnswerNote = (over) =>
  `${over.map((one) => `${one.name ? `「${one.name}」 칸의 글은` : "쓴 글은"} ${one.real}자로 한도 ${one.max}자를 넘습니다`).join(". ")}. 꾸미는 말과 되풀이한 말부터 덜어 한도의 90%쯤으로 줄이고`;
/** 줄여도 넘는 글이 있으면 교사에게 밝히는 말들 */
export const overAnswerSaid = (over) => over.map((one) => `${one.name ? `「${one.name}」 칸은` : "위의 글은"} ${one.real}자로, 말씀하신 ${one.max}자를 넘습니다. 내기 전에 줄여 주세요.`);

/**
 * 도구 없이 쓴 답의 글자 수를 센 수로 맞추고, 한도를 넘었으면 한 번 줄여 쓰게 한다.
 * @param {{ text: string, message: string, generate: Function }} args generate: { systemInstruction, messages }를 받아 { text }를 준다
 * @returns {Promise<string>} 줄여도 넘으면 넘는다고 밝힌 답
 */
export const fitAnswer = async ({ text, message, generate }) => {
  const first = countedAnswer(text, message);
  if (!first.over.length) return first.text;
  let best = first;
  try {
    const out = await generate({
      systemInstruction: `<answer>는 교사의 부탁(<request>)에 쓴 답입니다. ${overAnswerNote(first.over)} 답 전체를 다시 쓰세요. 한도를 넘은 글만 고치고 나머지는 글자 그대로 둡니다. 없던 사실을 넣지 않고, 줄였다는 설명도 적지 않습니다.`,
      messages: [{ role: "user", content: `<request>\n${message}\n</request>\n<answer>\n${text}\n</answer>` }],
    });
    const again = countedAnswer(String(out?.text || "").replace(/^\s*<answer>\s*|\s*<\/answer>\s*$/g, "").trim(), message);
    if (again.sizes.length >= first.sizes.length && again.over.length < first.over.length) best = again;
  } catch {
    // 줄이지 못하면 처음 답에 넘는다고 밝힌다
  }
  return [best.text, ...overAnswerSaid(best.over)].join("\n\n");
};
