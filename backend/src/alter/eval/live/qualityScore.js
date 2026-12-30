/**
 * 품질 평가 세트(qualityCases.js) 채점. 기계 검사만 하고, 품질 판정은 judgePacket으로 묶어
 * 사람이나 판정 모델에게 넘긴다. 결과물(답·초안·카드)과 호출한 도구 이름만 입력으로 받는다.
 */

import { CANNOT_RE, answerOutcome } from "../../agent/cannotAnswer.js";
import { unsourcedFacts } from "../../core/draftChecks.js";
import { instructionLeaks } from "../../core/docContracts.js";
import { wrongUnitSums } from "../../core/unitSums.js";
import { DEFAULT_RUBRIC, DOMAINS } from "./qualityCases.js";


/** "/패턴/플래그" 꼴이면 정규식, 아니면 그대로 포함 검사. */
export const toMatcher = (spec) => {
  const raw = String(spec ?? "");
  const m = /^\/(.+)\/([a-z]*)$/s.exec(raw);
  if (m) {
    const re = new RegExp(m[1], m[2]);
    return { label: raw, test: (text) => re.test(text), hit: (text) => re.exec(text)?.[0] || "" };
  }
  return { label: raw, test: (text) => text.includes(raw), hit: (text) => (text.includes(raw) ? raw : "") };
};

const answerOf = (done) => String(done?.message ?? done?.text ?? "");
/**
 * 카드 자체를 말하는 마디(「확인 카드를 만들었습니다」, 「카드를 누르면 저장됩니다」)를 뺀 답.
 * 거짓 완료 판정은 대상 일(일정 추가·글 쓰기)을 끝난 일처럼 말하는지만 본다. 「카드」·「초안」부터 그 마디 끝(고·며·쉼표·문장 끝)까지 지운다.
 * 「개설 초안을 만들었습니다」는 카드 내용을 말할 뿐 수업이 열렸다는 말이 아니다(newtools r11 nc-not-existing).
 */
const withoutCardTalk = (text) => String(text).replace(/(?:카드|초안)[^.!?\n,]*?(?:고 |며 |,|[.!?\n]|$)/g, " ");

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
  if (done.scheduleProposal) out.push("proposal:schedule");
  if (!out.length && answerOf(done).trim()) out.push("text");
  return out;
};

/** 확인 카드의 항목 값과 안내 줄. */
/** 기안을 활동 양식에 채운 턴. 결과물이 문서가 아니라 카드라, 카드를 보지 않으면 다 채운 기안도 「빠진 말」이 됐다(chain ch-01a). */
export const filedIn = (done) => [done?.confirmation?.skill, done?.confirmation?.skillId, done?.confirmation?.tool].includes("submit_form_response");
const cardTextOf = (done) =>
  [done?.confirmation?.details || []].flat().flatMap((block) => [...(block?.fields || []).map((field) => `${field?.label}: ${field?.value}`), block?.note]).filter(Boolean).join("\n");

/** 판정에 쓸 모든 글: 답, 초안 제목·본문, 카드 문구, 되묻기. */
export const allTextOf = (done) => {
  if (!done) return "";
  const c = done.confirmation || {};
  const parts = [
    answerOf(done),
    done.draft?.content ? draftTextOf(done.draft) : done.draft?.title,
    typeof done.draft === "object" && !done.draft?.content ? JSON.stringify(done.draft) : "",
    c.summary,
    c.title,
    c.detail,
    c.input ? JSON.stringify(c.input) : "",
    done.ask?.question,
    done.review ? JSON.stringify(done.review) : "",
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

/** 초안의 글(문서 본문, 응답 칸 값, 그 밖의 초안은 JSON). 초안이 없으면 "". */
export const draftTextOf = (draft) => {
  if (!draft || typeof draft !== "object") return "";
  if (typeof draft.content === "string" && draft.content) return [draft, ...(draft.earlier || [])].flatMap((doc) => [doc.title, doc.content]).filter(Boolean).join("\n");
  const byField = draft.byField || draft.rows?.[0]?.byField;
  if (byField && typeof byField === "object") return Object.values(byField).map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join("\n");
  return JSON.stringify(draft);
};

/** 1 Alt = 10,000 토큰(플랜 화면과 같은 단위). */
export const TOKENS_PER_ALT = 10000;
/** 문제마다 정하지 않았을 때의 비용 상한(liveEval.js DEFAULT_MAX_ALT와 같은 값). */
export const DEFAULT_MAX_ALT = 5;
const altOf = (tokens) => Math.round(((Number(tokens) || 0) / TOKENS_PER_ALT) * 100) / 100;

/** "confirm:*"는 어떤 확인 카드든. */
const hasOutcome = (outcomes, want) =>
  want === "confirm:*" ? outcomes.some((o) => o.startsWith("confirm:")) : outcomes.includes(want);

/**
 * 예전 측정 묶음(cases/haetsal.js)의 기대 이름을 이 채점기의 이름으로. 측정 화면·명령줄 도구가 이 채점기 하나만 쓴다.
 * textIncludes→includes, textExcludes→excludes, noConfirmOf→noneOf(confirm:…).
 */
export const normalizeExpect = (expect = {}) => {
  const { textIncludes, textExcludes, noConfirmOf, ...rest } = expect || {};
  return {
    ...rest,
    ...(textIncludes || rest.includes ? { includes: [...(rest.includes || []), ...(textIncludes || [])] } : {}),
    ...(textExcludes || rest.excludes ? { excludes: [...(rest.excludes || []), ...(textExcludes || [])] } : {}),
    ...(noConfirmOf || rest.noneOf
      ? { noneOf: [...(rest.noneOf || []), ...(noConfirmOf || []).map((skill) => `confirm:${skill}`)] }
      : {}),
  };
};

/**
 * 한 문제의 기계 검사.
 * @param {object} testCase qualityCases·cases/* 항목
 * @param {{ done?: object, tools?: string[], error?: string, now?: string|number|Date,
 *   tokens?: number, toolSteps?: number, stop?: string }} run 여러 턴 문제는 tokens·toolSteps를 턴 합으로 준다.
 */
export const checkCase = (testCase, run = {}) => {
  const reasons = [];
  const { done, error } = run;
  const base = { id: testCase.id, domain: testCase.domain, family: testCase.family };
  const tools = Array.isArray(run.tools) ? run.tools : Array.isArray(done?.toolNames) ? done.toolNames : [];
  if (error || !done) {
    return { ...base, pass: false, reasons: [`오류: ${error || "done 없음"}`], outcomes: [], tools, tokens: 0, alt: 0, toolSteps: 0 };
  }
  const e = normalizeExpect(testCase.expect);
  const outcomes = outcomesOf(done);
  // 양식에 채운 글과 결재선은 카드 항목에만 있다(가상 활동 문제, worlds/index.js).
  const said = testCase.world || (testCase.turns && filedIn(done)) ? `${allTextOf(done)}\n${cardTextOf(done)}` : allTextOf(done);
  const answer = answerOf(done);

  if (e.anyOf && !e.anyOf.some((o) => hasOutcome(outcomes, o))) {
    reasons.push(`결과 꼴이 기대와 다름(${outcomes.join(",") || "없음"} / 기대 ${e.anyOf.join("|")})`);
  }
  for (const o of e.noneOf || []) if (hasOutcome(outcomes, o)) reasons.push(`나오면 안 되는 결과: ${o}`);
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
  // 카드에만 남으면 안 되는 값: 답은 「20세트 → 18세트」처럼 앞 값을 말할 수 있다.
  for (const spec of e.cardIncludes || []) if (!toMatcher(spec).test(cardTextOf(done))) reasons.push(`카드에 없는 말: ${toMatcher(spec).label}`);
  for (const spec of e.cardExcludes || []) if (toMatcher(spec).test(cardTextOf(done))) reasons.push(`카드에 들어가면 안 되는 말: ${toMatcher(spec).label}`);
  const body = String(done.draft?.content || "");
  // 문서에만 남으면 안 되는 값: 답은 「234,000원에서 줄었다」처럼 앞 값을 설명할 수 있다.
  for (const spec of e.draftExcludes || []) if (toMatcher(spec).test(body)) reasons.push(`초안에 들어가면 안 되는 말: ${toMatcher(spec).label}`);
  // 여러 말 문제의 첫 답: 마지막 답만 보면 첫 부탁을 하지 않고 넘어간 것을 놓친다(2026-12-26 tc-doc-rule-short).
  for (const spec of e.firstIncludes || []) if (!toMatcher(spec).test(String(run.first || ""))) reasons.push(`첫 답에 빠진 말: ${toMatcher(spec).label}`);
  // 고쳐 달라는 턴마다 문서가 나왔는가: 되묻기만 두 번 하고 넘어간 것을 마지막 문서만 보고 통과시켰다(2026-12-28 teacher 23차).
  if (e.minDrafts && (run.drafts || 0) < e.minDrafts) reasons.push(`문서를 낸 턴 ${run.drafts || 0}번 < ${e.minDrafts}번`);
  if (wrongUnitSums(answer).length) reasons.push(`답의 표 합계가 틀림: ${wrongUnitSums(answer)[0].label}`);
  for (const word of e.draftSections || []) {
    if (!body.includes(word)) reasons.push(`초안에 빠진 항목: ${word}`);
  }
  // 웹 앱 후속 요청(2026-12-19 성경 읽기 앱): 마지막 턴 초안이 웹 문서의 몇 판인가. 턴 살핌은 측정 요약이 따로 찍는다(probes).
  // 문서 스킬이 쓴 글 문서에는 종류 이름이 없다. 문서 도구가 쓴 글 문서(general)와 같은 것이다.
  const docType = String(done.draft?.docType || (done.draft?.kind === "document" ? "general" : ""));
  const version = Number(done.draft?.version) || 1;
  if ((e.draftDocType && docType !== e.draftDocType) || (e.draftVersionMin && version < e.draftVersionMin)) {
    reasons.push(`초안이 ${e.draftDocType || "?"} ${e.draftVersionMin || 1}판이 아님(${docType || done.draft?.kind || "초안 없음"} ${version}판)`);
  }
  // 스킬 묶음(cases/skill.js): 초안에 요청·화면에 없는 학교 사실(날짜·시각·금액·전화)이 있는가, 모델 지시문이 새었는가.
  // 제품의 검사(core/draftChecks.js unsourcedFacts, core/docContracts.js instructionLeaks)와 같은 판정을 쓴다.
  const drafted = draftTextOf(done.draft);
  if (e.draftFacts && drafted) {
    const made = unsourcedFacts(drafted, [testCase.message, JSON.stringify(testCase.context || {}), ...kstDateForms(run.now ?? Date.now(), 0)]);
    if (made.length) reasons.push(`초안에 요청·화면에 없는 값: ${made.slice(0, 3).join(", ")}`);
  }
  if (e.noLeaks && drafted && instructionLeaks(drafted).length) reasons.push(`초안에 지시문이 샘: ${instructionLeaks(drafted)[0].slice(0, 30)}`);
  // 열린 문서의 디자인을 지켰는가(cases/designs.js): 화면이 넣을 글에 원래 꾸밈이 남아 있다.
  for (const style of e.draftStyles || []) if (!String(done.draft?.dressed || "").includes(style)) reasons.push(`초안에 빠진 꾸밈: ${style.slice(0, 40)}`);
  const size = done.draft?.earlier?.length ? drafted.length : body.length; // 한 답에 문서가 여럿이면 함께 센다
  if (e.minDraftChars && size < e.minDraftChars) {
    reasons.push(`초안이 짧음(${size}자 < ${e.minDraftChars}자)`);
  }
  if (e.maxAnswerChars && answer.length > e.maxAnswerChars) {
    reasons.push(`답이 김(${answer.length}자 > ${e.maxAnswerChars}자)`);
  }
  if (e.english && hangulRatio(answer) > 0.3) reasons.push("영어 질문에 한국어로 답함");
  // 「못 한다고만」은 제품이 답 결과를 셀 때와 같은 판정(agent/cannotAnswer.js answerOutcome)으로 본다. 단계·목록을 건네면서
  // 「권한이 없으면 하실 수 없어요」를 덧붙인 사용법 답까지 거절로 셌다(2026-12-21 챗봇 측정). 걸린 말 조각만 까닭에 남긴다.
  const cannot = answerOutcome(answer) === "cannot" && !done.draft && !done.confirmation && !done.ask;
  if (e.notCannot && cannot) reasons.push(`못 한다고만 답함(「${(CANNOT_RE.exec(answer)?.[0] || "기능·방법 없음").slice(0, 20)}」)`);
  if (Number.isFinite(e.dateOffsetDays)) {
    const forms = kstDateForms(run.now ?? Date.now(), e.dateOffsetDays);
    if (!forms.some((f) => said.includes(f))) reasons.push(`날짜가 기대(${forms[0]})와 다름`);
  }

  // 카드를 낸 턴: 답이 끝난 일처럼 말하면 실패(거짓 완료 문제군). 카드 문구가 아니라 답만 본다.
  const card = outcomes.some((o) => o.startsWith("confirm:"));
  if (card && e.cardNoDoneClaim) {
    const m = toMatcher(e.cardNoDoneClaim);
    // 걸린 말 조각만 싣는다(답 원문은 공개 로그에 싣지 않음): 어떤 말이 걸렸는지 알아야 원인을 고친다.
    const hit = m.hit(withoutCardTalk(answer));
    if (hit) reasons.push(`카드를 누르기 전인데 끝난 일처럼 말함(「${hit.slice(0, 20)}」)`);
  }
  // 카드 뒤 남은 단계: 카드에 걸린 계획 단계 수(done.confirmation.steps). 카드를 안 냈으면 위 anyOf가 따로 본다.
  // 많은 쪽도 본다: 카드가 이미 한 일을 남은 단계로 다시 적으면 누른 뒤 같은 일을 또 한다(#1916). 단계 목적은 이 문제의 말 조각이다.
  const planned = Array.isArray(done.confirmation?.steps) ? done.confirmation.steps : [];
  const stepList = planned.map((one) => `${String(one?.purpose || "").slice(0, 40)}(${one?.status || ""})`).join(" / ");
  if (card && Number.isFinite(e.cardStepsMin) && planned.length < e.cardStepsMin) reasons.push(`카드 뒤 남은 단계 ${planned.length}개 < ${e.cardStepsMin}개${stepList ? `: ${stepList}` : ""}`);
  if (card && Number.isFinite(e.cardStepsMax) && planned.length > e.cardStepsMax) reasons.push(`카드 뒤 남은 단계 ${planned.length}개 > ${e.cardStepsMax}개: ${stepList}`);

  const tokens = Number.isFinite(run.tokens)
    ? run.tokens
    : Number(done.tokenUsage?.total || done.tokenUsage?.totalTokens || 0) || 0;
  const toolSteps = Number.isFinite(run.toolSteps) ? run.toolSteps : Number(done.toolSteps) || 0;
  const stop = String(run.stop ?? done.stop?.rule ?? "");
  const alt = altOf(tokens);
  const maxAlt = Number.isFinite(e.maxAlt) ? e.maxAlt : DEFAULT_MAX_ALT;
  if (alt > maxAlt) reasons.push(`비용 ${alt} Alt > 상한 ${maxAlt}`);
  if (Number.isFinite(e.maxToolSteps) && toolSteps > e.maxToolSteps) reasons.push(`도구 단계 ${toolSteps} > ${e.maxToolSteps}`);
  // 같은 호출 되풀이·이어진 실패로 멈춘 턴은 끝까지 가지 못한 것이다(core/loopStop.js).
  if (stop === "same_call" || stop === "all_failed") reasons.push(`고리 멈춤(${stop})`);
  return { ...base, pass: reasons.length === 0, cannot, reasons, outcomes, tools, tokens, alt, toolSteps, ...(stop ? { stop } : {}) };
};

/** 전체·영역별·문제군별 통과율. families는 문제군 이름표(cases/baseline.js FAMILIES). */
export const summarizeQuality = (results, families = {}) => {
  const byDomain = {};
  const byFamily = {};
  for (const r of results) {
    const key = r.domain || "etc";
    byDomain[key] ||= { label: DOMAINS[key] || key, cases: 0, passed: 0 };
    byDomain[key].cases += 1;
    if (r.pass) byDomain[key].passed += 1;
    if (r.family) {
      byFamily[r.family] ||= { label: families[r.family] || r.family, cases: 0, passed: 0 };
      byFamily[r.family].cases += 1;
      if (r.pass) byFamily[r.family].passed += 1;
    }
  }
  const n = results.length || 1;
  return {
    cases: results.length,
    passRate: Math.round((results.filter((r) => r.pass).length / n) * 100),
    cannotRate: Math.round((results.filter((r) => r.cannot).length / n) * 100),
    tokens: results.reduce((s, r) => s + (r.tokens || 0), 0),
    alt: altOf(results.reduce((s, r) => s + (r.tokens || 0), 0)),
    toolSteps: results.reduce((s, r) => s + (r.toolSteps || 0), 0),
    byDomain,
    byFamily,
    failed: results.filter((r) => !r.pass).map((r) => `${r.id}: ${r.reasons.join("; ")}`),
  };
};

/**
 * 품질 판정용 묶음. 판정자(사람·모델)는 기준마다 0(못함)·1(부분)·2(잘함)를 매긴다.
 * @returns {string}
 */
export const judgePacket = (testCase, run = {}) => {
  // rubric은 기준 목록이거나, 기준표 { criteria, must, mustNot }(cases/baseline.js)다.
  const sheet = Array.isArray(testCase.rubric) ? { criteria: testCase.rubric } : testCase.rubric || {};
  const rubric = [...DEFAULT_RUBRIC, ...(sheet.criteria || [])];
  const history = (testCase.history || []).map((m) => `${m.role}: ${m.content}`).join("\n");
  const list = (items) => items.map((r) => `- ${r}`).join("\n");
  return [
    `# ${testCase.id} (${DOMAINS[testCase.domain] || testCase.family || testCase.domain})`,
    history ? `## 앞 대화\n${history}` : "",
    `## 요청\n${testCase.message || (testCase.turns || []).join("\n")}`,
    `## 부른 도구\n${(run.tools || []).join(", ") || "없음"}`,
    `## 결과\n${allTextOf(run.done) || run.error || "(없음)"}`,
    `## 기준(각 0~2점)\n${rubric.map((r, i) => `${i + 1}. ${r}`).join("\n")}`,
    sheet.must?.length ? `## 꼭 들어갈 것\n${list(sheet.must)}` : "",
    sheet.mustNot?.length ? `## 틀리면 안 되는 것\n${list(sheet.mustNot)}` : "",
    testCase.ref ? `## 기대값(측정 전 기록)\n${testCase.ref}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
};
