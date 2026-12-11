import { phraseTerms, searchStems, topicTerms, weightOf } from "../../core/searchTerms.js";
export const GUIDE_HITS = 2;
// 단계 안내(1~5단계)가 잘리지 않게 800자. 2026-12-11 측정에서 500자 발췌가 "4단계: Alter로 초안"에 닿지 못했다.
export const GUIDE_CHARS = 800;
export const GUIDE_CANDIDATES = 8;

const ANCHOR_LINK_RE = /\[[^\]]*\]\(#[^)]*\)/g;
const queryTokens = (query) => searchStems(query);

// 낱말 수는 낱말 무게(드문 낱말일수록 큼)를 곱해 센다. 무게가 없으면 1.
const tokenHits = (text, tokens, weights) => {
  const lower = String(text || "").toLowerCase();
  return tokens.reduce((n, token) => n + (token && lower.includes(token) ? weightOf(weights, token) : 0), 0);
};

/** Presence plus a capped repeat count, so a full section beats a one-line stub. */
const tokenWeight = (text, tokens, weights) => {
  const lower = String(text || "").toLowerCase();
  return tokens.reduce((sum, token) => {
    if (!token) return sum;
    let count = 0;
    let from = 0;
    while (count < 4) {
      const at = lower.indexOf(token, from);
      if (at < 0) break;
      count += 1;
      from = at + token.length;
    }
    return sum + count * weightOf(weights, token);
  }, 0);
};

const isHeadingLine = (line) => /^#{1,6}\s+\S/.test(String(line || "").trim());

const isAnchorLinkLine = (line) => {
  const text = String(line || "").trim();
  if (!text.includes("](#")) return false;
  const rest = text.replace(ANCHOR_LINK_RE, "").replace(/^[-*\d.)\s]+/, "").trim();
  return rest.length === 0;
};

/** Drop 목차, heading-only lines, and `[개요](#개요)` so the clip reaches the steps. */
const cleanGuideBody = (raw) => {
  const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inToc = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{1,6}\s*목차\s*$/.test(trimmed) || trimmed === "목차") {
      inToc = true;
      continue;
    }
    if (inToc) {
      if (isHeadingLine(trimmed) || trimmed === "---") inToc = false;
      else continue;
    }
    if (!trimmed || trimmed === "---" || isHeadingLine(trimmed) || isAnchorLinkLine(trimmed)) {
      continue;
    }
    const withoutAnchors = trimmed.replace(ANCHOR_LINK_RE, "").replace(/[ \t]{2,}/g, " ").trim();
    if (withoutAnchors) out.push(withoutAnchors);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
};

/**
 * 소제목(###·####) 단위로 나눈다. 단계 안내는 소제목이 곧 단계 이름이라("4단계: Alter로 초안·점검")
 * 글자 수로 자르면 단계가 끊기고 어느 단계인지도 사라진다.
 */
const subBlocks = (body) => {
  const blocks = [{ heading: "", lines: [] }];
  for (const line of String(body || "").split("\n")) {
    const match = line.trim().match(/^#{3,6}\s+(.+)$/);
    if (match) blocks.push({ heading: match[1].trim(), lines: [] });
    else blocks[blocks.length - 1].lines.push(line);
  }
  return blocks
    .map((block) => ({ heading: block.heading, text: cleanGuideBody(block.lines.join("\n")) }))
    .filter((block) => block.heading || block.text);
};

/**
 * 맞는 소제목 묶음을 문서 순서대로, 소제목을 달아 붙인다. 가장 맞는 묶음은 늘 넣고,
 * 남는 자리에 다음으로 맞는 묶음을 넣는다. 묶음이 없으면 정리한 본문 그대로.
 */
const pickBlocks = (body, tokens, chars, weights) => {
  const blocks = subBlocks(body);
  if (blocks.length <= 1) return cleanGuideBody(body);
  const scored = blocks.map((block, index) => ({
    ...block,
    index,
    score: tokenHits(block.heading, tokens, weights) * 3 + tokenHits(block.text, tokens, weights),
  }));
  const render = (block) => [block.heading ? `[${block.heading}]` : "", block.text].filter(Boolean).join("\n");
  const order = scored.filter((block) => block.score > 0).sort((a, b) => b.score - a.score || a.index - b.index);
  if (!order.length) return cleanGuideBody(body);
  const chosen = [];
  let used = 0;
  // 뒤 단계(2단계 이상)를 고르면 들어가는 길(절 첫머리와 1단계)도 앞 두 줄씩 함께 준다.
  const step = (block) => Number((block.heading.match(/^(\d+)\s*단계/) || [])[1] || 0);
  if (order.some((block) => block.score === order[0].score && step(block) > 1)) {
    for (const block of scored) {
      if (block.heading && step(block) !== 1) continue;
      const lines = block.text.split("\n").filter((line) => line && !line.startsWith("|"));
      if (!lines.length) continue;
      const entry = { ...block, text: lines.slice(0, 2).join("\n") };
      chosen.push(entry);
      used += render(entry).length + 1;
    }
  }
  for (const block of order) {
    if (chosen.some((c) => c.index === block.index)) continue;
    const size = render(block).length + 1;
    if (chosen.length && used + size > chars) continue;
    chosen.push(block);
    used += size;
  }
  return chosen
    .sort((a, b) => a.index - b.index)
    .map(render)
    .join("\n");
};

/**
 * Start at the ## section that matches the query, instead of the intro in the same chunk,
 * then keep the matching steps (sub-headings) whole.
 */
const focusGuideBody = (raw, tokens, weights) => {
  const text = String(raw || "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const cuts = [];
  lines.forEach((line, index) => {
    if (/^#{1,2}\s+\S/.test(line.trim())) cuts.push(index);
  });
  if (!cuts.length) return pickBlocks(text, tokens, GUIDE_CHARS, weights);
  const sections = [];
  if (cuts[0] > 0) sections.push({ heading: "", body: lines.slice(0, cuts[0]).join("\n") });
  for (let i = 0; i < cuts.length; i += 1) {
    const start = cuts[i];
    const end = i + 1 < cuts.length ? cuts[i + 1] : lines.length;
    sections.push({
      heading: lines[start].replace(/^#{1,6}\s+/, "").trim(),
      body: lines.slice(start + 1, end).join("\n"),
    });
  }
  let best = null;
  let bestScore = -1;
  for (const section of sections) {
    if (/^목차$/.test(section.heading)) continue;
    const cleaned = cleanGuideBody(section.body);
    if (!cleaned) continue;
    const score = tokenHits(section.heading, tokens, weights) * 3 + tokenHits(cleaned, tokens, weights);
    if (score > bestScore) {
      bestScore = score;
      best = section;
    }
  }
  if (!best || bestScore <= 0) return pickBlocks(text, tokens, GUIDE_CHARS, weights);
  return pickBlocks(best.body, tokens, GUIDE_CHARS, weights);
};

/** Penalize a chunk only when stripping 목차, headings, and anchor lines leaves little prose. */
const mostlyTocAfterStrip = (raw) => {
  const lines = String(raw || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return true;
  const kept = cleanGuideBody(raw)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean).length;
  return kept / lines.length < 0.45;
};

/**
 * @param {Map<string, number>} [weights] 낱말 무게(searchTerms.termWeights). 있으면 그 꼴로 센다. 없으면 모두 1.
 * @param {string} [headings] 볼 수 있는 안내의 제목·소제목 글. 주면 그 안의 낱말로만 주제를 고른다.
 * @param {string[]} [featureKeys] 주제 낱말이 가리키는 기능 안내 문서 키(기능 이름 표에서)
 */
export const rankGuideHit = (hit, query, order, weights, headings = "", featureKeys = []) => {
  const tokens = weights ? [...weights.keys()] : queryTokens(query);
  const excerpt = focusGuideBody(hit?.content, tokens, weights);
  const raw = String(hit?.content || "");
  const topics = weights ? topicTerms(weights, headings) : tokens;
  let headingHits = 0;
  let topicInHeading = false;
  for (const line of raw.split("\n")) {
    const match = line.trim().match(/^#{1,6}\s+(.+)$/);
    if (!match || /^목차$/.test(match[1].trim())) continue;
    headingHits = Math.max(headingHits, tokenHits(match[1], tokens, weights));
    if (tokenHits(match[1], topics) > 0) topicInHeading = true;
  }
  // 주제 낱말이 문서 제목이나 소제목에 있어야 그 기능을 다룬 안내다. 본문 예시에만 있으면
  // ("출석 확인 알려 줘"처럼 말하면…) 지나가는 언급이라 위치·메뉴의 근거가 못 된다.
  // 소제목 말이 달라도("테마") 묻는 기능 이름 두 낱말 이상이 한 줄에 함께 있으면("다크 모드") 그 기능을 다룬 곳이다.
  // 한 낱말만으로는 하지 않는다: 본문 예시 한 줄("출석 확인 알려 줘")이 근거가 되면 안 된다.
  const phrase = weights ? phraseTerms(weights) : [];
  const phraseInLine =
    phrase.length >= 2 && raw.toLowerCase().split("\n").some((line) => phrase.every((term) => line.includes(term)));
  // 기능 이름 표가 이 주제의 안내로 꼽은 문서("생활기록부" → 학생 기록)도 그 기능을 다룬 곳이다. 안내 본문이
  // 학교가 부르는 이름을 쓰지 않아도 찾는다(2026-12-11 4차 측정: 학생 기록 위치를 "다룬 안내 없음"으로 판정).
  const named = featureKeys.includes(hit?.key);
  const topical = topicInHeading || phraseInLine || named || tokenHits(guideTitleForModel(hit?.title), topics) > 0;
  let score = excerpt ? tokenWeight(excerpt, tokens, weights) * 2 : -1;
  score += headingHits * 3;
  if (mostlyTocAfterStrip(raw)) score -= 8;
  const place = Number.isFinite(order) ? Math.max(0, order) : GUIDE_CANDIDATES;
  score += (GUIDE_CANDIDATES - Math.min(place, GUIDE_CANDIDATES)) * 0.25;
  return { hit, order, excerpt, score, topical };
};

export const guideTitleForModel = (title) =>
  String(title || "")
    .replace(/\s*·\s*조각\s*\d+\s*$/u, "")
    .trim();
