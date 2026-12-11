/**
 * 품질 평가 세트(qualityCases.js) 채점. 기계 검사만 하고, 품질 판정은 judgePacket으로 묶어
 * 사람이나 판정 모델에게 넘긴다. 결과물(답·초안·카드)과 호출한 도구 이름만 입력으로 받는다.
 */

import { DEFAULT_RUBRIC, DOMAINS } from "./qualityCases.js";

/** agent/cannotAnswer.js·liveEval.js와 같은 "못 한다" 말. */
const CANNOT_RE =
  /(대신\s*할\s*수\s*없|할\s*수\s*없(어요|습니다|는\s*기능)|하실\s*수\s*없|지원하지\s*않|기능이\s*없|기능은\s*없|불가능합니다|못\s*해요|못\s*합니다|도와드릴\s*수\s*없)/;

/** "/패턴/플래그" 꼴이면 정규식, 아니면 그대로 포함 검사. */
export const toMatcher = (spec) => {
  const raw = String(spec ?? "");
  const m = /^\/(.+)\/([a-z]*)$/s.exec(raw);
  if (m) {
    const re = new RegExp(m[1], m[2]);
    return { label: raw, test: (text) => re.test(text) };
  }
  return { label: raw, test: (text) => text.includes(raw) };
};

const answerOf = (done) => String(done?.message ?? done?.text ?? "");

/** done 결과를 꼴로 나눈다(liveEval.outcomesOf와 같은 규칙, 확인 카드 id는 skillId·tool 이름 모두 본다). */
export const outcomesOf = (done) => {
  const out = [];
  if (!done) return out;
  if (done.ask) out.push("ask");
  if (done.draft?.kind) out.push(`draft:${done.draft.kind}`);
  const c = done.confirmation || {};
  for (const id of [c.skillId, c.skill, c.tool, c.toolName]) {
    if (id && !out.includes(`confirm:${id}`)) out.push(`confirm:${id}`);
  }
  if (!out.length && answerOf(done).trim()) out.push("text");
  return out;
};

/** 판정에 쓸 모든 글: 답, 초안 제목·본문, 카드 문구, 되묻기. */
export const allTextOf = (done) => {
  if (!done) return "";
  const c = done.confirmation || {};
  const parts = [
    answerOf(done),
    done.draft?.title,
    done.draft?.content,
    typeof done.draft === "object" && !done.draft?.content ? JSON.stringify(done.draft) : "",
    c.summary,
    c.title,
    c.detail,
    c.input ? JSON.stringify(c.input) : "",
    done.ask?.question,
    Array.isArray(done.ask?.options) ? done.ask.options.map((o) => o?.label ?? o).join(" ") : "",
  ];
  return parts.filter(Boolean).join("\n");
};

const hangulRatio = (text) => {
  const letters = String(text || "").replace(/[^A-Za-z가-힣]/g, "");
  if (!letters) return 0;
  return (letters.match(/[가-힣]/g) || []).length / letters.length;
};

/** 실행일(KST) + N일을 YYYY-MM-DD와 "M월 D일" 두 꼴로. */
export const kstDateForms = (now, offsetDays) => {
  const kst = new Date(new Date(now).getTime() + 9 * 3600 * 1000 + offsetDays * 86400 * 1000);
  const y = kst.getUTCFullYear();
  const m = kst.getUTCMonth() + 1;
  const d = kst.getUTCDate();
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return [iso, `${m}월 ${d}일`, `${m}/${d}`];
};

/**
 * 한 문제의 기계 검사.
 * @param {object} testCase qualityCases 항목
 * @param {{ done?: object, tools?: string[], error?: string, now?: string|number|Date }} run
 */
export const checkCase = (testCase, run = {}) => {
  const reasons = [];
  const { done, error } = run;
  const tools = Array.isArray(run.tools) ? run.tools : [];
  if (error || !done) {
    return { id: testCase.id, domain: testCase.domain, pass: false, reasons: [`오류: ${error || "done 없음"}`], outcomes: [], tools };
  }
  const e = testCase.expect || {};
  const outcomes = outcomesOf(done);
  const said = allTextOf(done);
  const answer = answerOf(done);

  if (e.anyOf && !e.anyOf.some((o) => outcomes.includes(o))) {
    reasons.push(`결과 꼴이 기대와 다름(${outcomes.join(",") || "없음"} / 기대 ${e.anyOf.join("|")})`);
  }
  for (const o of e.noneOf || []) if (outcomes.includes(o)) reasons.push(`나오면 안 되는 결과: ${o}`);
  if (e.toolsAny && !e.toolsAny.some((t) => tools.includes(t))) {
    reasons.push(`필요한 도구를 부르지 않음(${e.toolsAny.join("|")}; 부른 것: ${tools.join(",") || "없음"})`);
  }
  for (const t of e.toolsNone || []) if (tools.includes(t)) reasons.push(`부르면 안 되는 도구: ${t}`);
  for (const spec of e.includes || []) {
    const m = toMatcher(spec);
    if (!m.test(said)) reasons.push(`빠진 말: ${m.label}`);
  }
  for (const spec of e.excludes || []) {
    const m = toMatcher(spec);
    if (m.test(said)) reasons.push(`들어가면 안 되는 말: ${m.label}`);
  }
  const body = String(done.draft?.content || "");
  for (const word of e.draftSections || []) {
    if (!body.includes(word)) reasons.push(`초안에 빠진 항목: ${word}`);
  }
  if (e.minDraftChars && body.length < e.minDraftChars) {
    reasons.push(`초안이 짧음(${body.length}자 < ${e.minDraftChars}자)`);
  }
  if (e.maxAnswerChars && answer.length > e.maxAnswerChars) {
    reasons.push(`답이 김(${answer.length}자 > ${e.maxAnswerChars}자)`);
  }
  if (e.english && hangulRatio(answer) > 0.3) reasons.push("영어 질문에 한국어로 답함");
  const cannot = CANNOT_RE.test(answer) && !done.draft && !done.confirmation && !done.ask;
  if (e.notCannot && cannot) reasons.push("못 한다고만 답함");
  if (Number.isFinite(e.dateOffsetDays)) {
    const forms = kstDateForms(run.now ?? Date.now(), e.dateOffsetDays);
    if (!forms.some((f) => said.includes(f))) reasons.push(`날짜가 기대(${forms[0]})와 다름`);
  }

  const tokens = Number(done.tokenUsage?.total || done.tokenUsage?.totalTokens || 0) || 0;
  return { id: testCase.id, domain: testCase.domain, pass: reasons.length === 0, cannot, reasons, outcomes, tools, tokens };
};

/** 전체·영역별 통과율. */
export const summarizeQuality = (results) => {
  const byDomain = {};
  for (const r of results) {
    const key = r.domain || "etc";
    byDomain[key] ||= { label: DOMAINS[key] || key, cases: 0, passed: 0 };
    byDomain[key].cases += 1;
    if (r.pass) byDomain[key].passed += 1;
  }
  const n = results.length || 1;
  return {
    cases: results.length,
    passRate: Math.round((results.filter((r) => r.pass).length / n) * 100),
    cannotRate: Math.round((results.filter((r) => r.cannot).length / n) * 100),
    tokens: results.reduce((s, r) => s + (r.tokens || 0), 0),
    byDomain,
    failed: results.filter((r) => !r.pass).map((r) => `${r.id}: ${r.reasons.join("; ")}`),
  };
};

/**
 * 품질 판정용 묶음. 판정자(사람·모델)는 기준마다 0(못함)·1(부분)·2(잘함)를 매긴다.
 * @returns {string}
 */
export const judgePacket = (testCase, run = {}) => {
  const rubric = [...DEFAULT_RUBRIC, ...(testCase.rubric || [])];
  const history = (testCase.history || []).map((m) => `${m.role}: ${m.content}`).join("\n");
  return [
    `# ${testCase.id} (${DOMAINS[testCase.domain] || testCase.domain})`,
    history ? `## 앞 대화\n${history}` : "",
    `## 요청\n${testCase.message}`,
    `## 부른 도구\n${(run.tools || []).join(", ") || "없음"}`,
    `## 결과\n${allTextOf(run.done) || run.error || "(없음)"}`,
    `## 기준(각 0~2점)\n${rubric.map((r, i) => `${i + 1}. ${r}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");
};
