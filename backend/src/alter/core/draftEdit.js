/**
 * 앞서 만든 문서를 고쳐 달라는 턴. "전개 3은 10분으로 줄이고 남는 5분은 정리에 넣어 줘"처럼
 * 한두 곳만 바꾸라는 말에 문서 전체를 새로 쓰면, 요청하지 않은 단계 시간이 바뀌고 지난 기록 예시·평가가
 * 빠진다(2026-12-12 9번 고치기 요청: 4,309자 → 3,130자, 정리 7→17분, 전개 1·2가 말없이 줄어듦).
 * 고치기는 앞 문서를 바탕으로 요청한 곳만 바꾸는 일이므로, 무엇이 바뀌었는지 코드가 앞 문서와 견주어 센다.
 */

import { leftoverLine, leftoverValues } from "./editTruth.js";
import { withoutTailTags } from "./historyTags.js";
import { quotedNames } from "./quotedName.js";
import { contractFor, stageLabel, stageTimes } from "./docContracts.js";

// 화면이 만드는 기록 줄 머리(frontend alterUi/draftHistory.ts). 웹 문서는 "[작성한 웹 문서「제목」 2판. …]".
// 제목 안의 「」도 제목이다: 첫 」에서 끊어 고친 문서의 이름이 「중2 과학 「전기와 자기」로 잘렸다(2026-12-27 teacher 20차).
// 웹 문서 머리 줄은 본문 없이 끝날 수 있다(HTML은 서버가 대화에서 읽음, core/webApp.js).
const MARK_RE = /\[작성한 (웹 )?문서「([^\n]*?)」([^」\]\n]*)\](?:\n|$)/;

const MARK_HEAD = "[작성한";

/**
 * 모델이 기록 머리 줄을 흉내 내 쓴 것을 떼어 낸다. 2026-12-19 시험 서버: "성경읽기 체크표가 있어야해요"에
 * 제목이 「[작성한 웹 문서「성경 읽기 앱 (웹 어플…」인 일반 문서가 생겼다. 앞 턴 기록에서 답 글 뒤에 머리 줄과
 * HTML이 이어 붙어 있으니, 모델이 그 꼴을 그대로 제목·본문에 썼고, 본문이 "<"로 시작하지 않아 웹 페이지로
 * 보이지 않았다. 머리 줄은 화면이 만든 기록 표시일 뿐이라 문서에 들어갈 일이 없다.
 */
export const unmarkDoc = ({ title = "", content = "" } = {}) => {
  let name = String(title || "").trim();
  // 제목이 머리 줄이면 「」 안의 이름만 쓴다. 대괄호로 시작하는 제목(「[공지] 2학기 「기후와 생활」 활동지」)은 사용자의 제목이다:
  // 모두 「기후와 생활」이 되어 활동지가 같은 이름의 수업안을 덮어썼다(#2847 47~50묶음, 다섯 번).
  if (name.startsWith(MARK_HEAD)) {
    const inner = name.match(/「([^」\n]+)」/);
    if (inner) name = inner[1].trim();
  }
  const body = String(content || "").replace(new RegExp(MARK_RE.source, "g"), "").trim();
  return { title: name, content: body };
};

/** 문서 도구를 부르는 대신 호출을 글로 쓴 것(「문서 작성⏎title: …⏎content:⏎…」, 2026-12-29 ch-05a). */
const CALL_RE = /(?:^|\n)(?:[^\n]{1,20}\n)?title:[ \t]*([^\n]+)\ncontent:[ \t]*\n?/;

/** 답 글이 기록 머리 줄을 흉내 냈으면 그 앞뒤를 가른다({ web, title, before, after }). 없으면 null. */
export const splitDocMark = (text) => {
  const body = String(text || "");
  const mark = body.match(MARK_RE);
  const call = mark ? null : body.match(CALL_RE);
  if (call) return { web: false, title: call[1].trim(), before: body.slice(0, call.index).trim(), after: body.slice(call.index + call[0].length).trim() };
  return mark && { web: Boolean(mark[1]), title: mark[2].trim(), before: body.slice(0, mark.index).trim(), after: body.slice(mark.index + mark[0].length).trim() };
};

/**
 * 이름 없이 온 본문의 문서 이름: 본문의 큰 제목(#), 고치던 문서의 이름, 본문의 작은 제목 차례로 찾는다. 없으면 "".
 * 다 쓴 글을 이름이 없다고 돌려보내면 처음부터 다시 쓴다(2026-12-27 of-unit-plan 109초, 이름과 본문 중 무엇이 빈 것인지는 기록에 없었다).
 */
export const titleFor = (content, prior) => {
  const heading = (re) => String(content || "").match(re)?.[1].replace(/[*_`]/g, "").trim();
  return heading(/^#[ \t]+(.+)$/m) || String(prior?.title || "").trim() || heading(/^#{2,3}[ \t]+(.+)$/m) || "";
};

/**
 * 계획서를 「결과 보고서로 써 줘」라는 말에 새로 쓴 글이 앞 문서의 이름 「… 운영 계획」을 그대로 달고 왔으면 그 끝만 바꾼 이름. 아니면 "".
 * 본문에 큰 제목이 없으면 아래 renamedFrom이 이름을 찾지 못한다(2026-12-27 fix3188b·teacher21 tc-draft-result).
 * 앞 문서의 줄이 많이 남았으면 그 계획서를 고친 것이다(「결과 보고 일정도 넣어 줘」).
 */
const KEPT_SHARE = 0.6;
const reportOf = (prior, content, request) => {
  const plan = contractFor({ title: prior.title });
  if (plan?.id !== "plan" || contractFor({ request })?.id !== "report") return "";
  const lines = String(prior.content).split("\n").map(squash).filter(Boolean);
  const now = new Set(String(content).split("\n").map(squash));
  const at = prior.title.search(plan.match);
  if (at < 1 || lines.filter((line) => now.has(line)).length > lines.length * KEPT_SHARE) return "";
  return `${prior.title.slice(0, at).trim()} 결과 보고`;
};

/**
 * 앞 문서의 이름 그대로 왔는데(또는 이름 없이) 본문 첫 줄의 제목이 같은 일의 다른 문서 이름이면 그 제목. 아니면 "".
 * 「결과 보고서로 써 줘」에 본문은 「… 캠프 결과 보고」인데 카드 이름은 앞 문서의 「… 캠프 운영 계획」이었다(2026-12-27 fix3163b tc-draft-result).
 * 앞 문서에도 있던 제목이나 번호 붙은 항목 제목, 앞 문서 이름과 겹치는 낱말이 없는 제목은 항목 이름일 수 있어 쓰지 않는다.
 */
export const renamedFrom = ({ title = "", content = "" } = {}, prior, request = "") => {
  if (!prior?.title || (title && squash(title) !== squash(prior.title))) return "";
  const report = reportOf(prior, content, request);
  const first = String(content).trimStart().split("\n", 1)[0].match(/^#{1,2}[ \t]+(?!\d+[.)\s])(.+)$/)?.[1].replace(/[*_`]/g, "").trim();
  if (!first || squash(first) === squash(prior.title) || squash(prior.content).includes(squash(first))) return report;
  const known = wordsOf(prior.title);
  return [...wordsOf(first)].some((word) => known.has(word)) ? first : report;
};

/**
 * 고친 본문의 큰 제목이 고치던 문서의 이름(또는 그 큰 제목)인데 다른 이름을 달고 왔으면 고치던 문서의 이름. 아니면 "".
 * 화면은 같은 이름의 카드를 새 판으로 바꾼다. 활동지를 고친 본문이 1차 수업안의 이름으로 와서 수업안을 덮어쓰고
 * 활동지는 옛 판으로 남았다(2026-12-28 #2847 47·48묶음, 세 번).
 */
export const ownTitleOf = ({ title = "", content = "" } = {}, prior) => {
  const top = (text) => squash(String(text || "").match(/^#[ \t]+(.+)$/m)?.[1].replace(/[*_`]/g, ""));
  const own = squash(prior?.title);
  const now = top(content);
  if (!own || !now || !title || squash(title) === own || squash(title) === now) return "";
  return now === own || now === top(prior.content) ? prior.title : "";
};

/** 기록 줄에 문서 초안(일반·웹)이 들었는가. */
export const hasDocMark = (text) => MARK_RE.test(String(text || ""));
/** 기록 줄에 든 초안이 웹 문서인가(턴 살핌이 센다, core/turnProbe.js). */
export const hasWebDocMark = (text) => String(text || "").match(MARK_RE)?.[1] === "웹 ";

/**
 * 대화 기록에서 가장 최근에 만든 글 문서(제목·본문). 없으면 null.
 * 가장 최근 초안이 웹 앱이면 null: 웹 앱은 서버가 대화에서 읽어 웹 앱 도구가 고친다(core/webApp.js).
 * 기록 줄로 웹 앱인지·몇 판인지 짐작하던 것(2026-12-18~19)은 걷어냈다.
 */
const docsIn = (text) => {
  const marks = [...String(text || "").matchAll(new RegExp(MARK_RE.source, "g"))];
  return marks.map((m, i) => ({ web: Boolean(m[1]), title: m[2].trim(), content: withoutTailTags(text.slice(m.index + m[0].length, marks[i + 1]?.index).trim()) }));
};
/** 한 턴에 만든 문서 여럿(core/draftBundle.js) 가운데 이번 말이 제목 낱말로 가리킨 것. 가리키지 않았으면 맨 앞(마지막에 만든 것). */
const namedDoc = (docs, message) => {
  const words = (doc) => doc.title.split(/[\s「」()·,]+/).filter((w) => w.length >= 2);
  const own = (doc) => words(doc).filter((w) => docs.every((other) => other === doc || !words(other).includes(w)));
  return docs.find((doc) => own(doc).some((w) => String(message || "").includes(w))) || docs[0];
};
/**
 * 문서 뒤에 「문서는 새로 만들지 말고 이 답에 바로 써 줘」로 받은 글이 열려 있는가. 그러면 이어지는 「날짜도 넣어서 다시 써 줘」는 그 글을 고치는 말이다.
 * 앞의 규정 문서를 고치고 「가정통신문에는 이미 들어가 있습니다」라고 답했다(2026-12-29 #2847 59묶음). 문서를 가리키는 말이면 문서다.
 */
const IN_ANSWER = "답에";
const THE_DOC = "문서";
const OPEN_MIN = 250;
const NOT_THIS = "말고";
const EXAM = "기말고사"; // 「말고」가 들어 있는 이름
/** 「문서는 만들지 말고 채팅 답에 두 표를 보여 줘」인가. 답에 쓴 표를 문서 카드로 옮기면 안 된다(#2847 71·74·75묶음). */
export const wantsInAnswer = (message) => [THE_DOC, NOT_THIS, IN_ANSWER].every((word) => String(message || "").replaceAll(EXAM, "").includes(word));
const answeredInText = (rows, doc, message) => {
  const said = String(message || "");
  if (!said || said.includes(THE_DOC) || doc.title.split(/[\s「」()·,]+/).some((word) => word.length >= 2 && said.includes(word))) return false;
  const at = rows.findIndex((row) => row?.role === "user" && String(row.content || "").includes(IN_ANSWER));
  return at >= 0 && rows.slice(at).some((row) => row?.role === "assistant" && String(row.content || "").trim().length >= OPEN_MIN);
};
/** 이 대화의 다른 글 문서들. 같은 제목은 가장 나중 판만, 최근 것부터. */
const otherDocs = (history, doc) => {
  const seen = new Set([squash(doc.title)]);
  return history
    .filter((row) => row?.role === "assistant")
    .toReversed()
    .flatMap((row) => docsIn(String(row.content || "")))
    .filter((one) => one.content && !one.web && !seen.has(squash(one.title)) && seen.add(squash(one.title)));
};
/**
 * @param {string} [title] 이 제목의 문서가 대화에 있으면 그것을 고른다(만든 초안의 앞 판을 찾을 때).
 * @returns {{ title: string, content: string, others?: { title: string, content: string }[], bundled?: boolean } | null}
 *   bundled: 한 답에 문서 여럿을 만들었는가. beside: 그 답의 다른 글 문서들.
 *   others: 대화의 다른 문서. 말이 어느 문서인지 가리키지 않아도 고칠 글이 든 문서를 찾는다(tools/defs/editDocument.tool.js).
 */
export const priorDocFromHistory = (history, message = "", title = "") => {
  if (!Array.isArray(history)) return null;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const row = history[i];
    if (row?.role !== "assistant") continue;
    const text = String(row.content || "");
    const docs = docsIn(text);
    if (!docs.length) continue;
    if (docs[0].web) return null;
    const texts = docs.filter((one) => one.content && !one.web);
    const doc = namedDoc(texts, message);
    if (!doc) continue;
    if (answeredInText(history.slice(i + 1), doc, message)) return null;
    const others = otherDocs(history, doc).map((one) => ({ title: one.title, content: one.content }));
    const same = title && squash(title) !== squash(doc.title) && others.find((one) => squash(one.title) === squash(title));
    return same || { title: doc.title, content: doc.content, ...(others.length ? { others } : {}), ...(docs.length > 1 ? { bundled: true, beside: texts.filter((one) => one !== doc).map((one) => ({ title: one.title, content: one.content })) } : {}) };
  }
  return null;
};

const squash = (text) => String(text || "").replace(/\s+/g, "");

// 고치라는 말. "다시 써 줘"는 새로 쓰라는 뜻일 수 있어 넣지 않는다.
const REVISE_RE = /(고쳐|고치|바로잡|바꿔|바꾸|줄여|줄이|늘려|늘리|다듬|추가|넣어|넣고|빼|수정|옮겨|합쳐|나눠|붙여|더해|더하고|구체적으로|더\s*자세)/;
// 「1학기랑 2학기 문서를 따로 나눠 줘」도 새 문서 여럿을 부탁한 말이다. 고치기로 읽어 같은 제목으로 넘기라고 시키는 바람에 한 문서 안의 표 둘이 됐다(ch-38a).
const NEW_DOC_RE = /(새로\s*(?:써|만들|작성)|새\s*문서|하나\s*더|따로\s*(?:써|만들)|다른\s*문서|처음부터|문서(?:를|로)?\s*(?:각각\s*)?(?:따로|둘로|두\s*개로)|(?:별도의?|따로)\s*문서로)/;
export const asksNewDoc = (message) => NEW_DOC_RE.test(String(message || ""));
// 글 분량을 줄이라는 말. 시간을 줄이라는 "10분으로 줄이고"는 아니다.
const SHORTEN_RE = /(짧게|간단히|간단하게|요약|분량|줄글|한\s*(?:장|쪽)으로|핵심만)/;
const DROP_RE = /(빼|삭제|지워|없애)/;

// 문서 안을 가리키는 말. "공지로 넣어 줘"처럼 문서를 다른 곳에 옮기라는 말은 고치기가 아니다.
const DOC_PART_RE = /(문서|본문|계획안|안내문|통신문|내용|부분|문단|단락|표|예시|예상\s*답|문장|제목|발문|활동|평가|출구표|시간|분량|말투|어투)/;

const wordsOf = (text) => new Set(String(text || "").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 2));
const RELATED = 0.25;
/** 쓴 글이 앞 문서에서 나온 것인가: 앞 문서 낱말이 새 글에 넉 단어에 하나는 남아 있는가. */
const comesFrom = (prior, content) => {
  const before = [...wordsOf(prior)];
  const after = wordsOf(content);
  return before.length > 0 && before.filter((word) => after.has(word)).length >= Math.min(before.length, after.size) * RELATED;
};

/**
 * 이번 말이 앞 문서를 고쳐 달라는 말인가. 같은 제목으로 다시 쓰면 고친 것으로 본다.
 * 말에 「넣어」·「문서」가 있어도 쓴 글(content)이 앞 문서와 다른 글이면 새 문서다(#2861: 독서 주간 기안을 앞의 상담 안내 고치기로 읽음).
 */
export const isDocEdit = (message, prior, title = "", content = "") => {
  if (!prior) return false;
  const text = String(message || "");
  if (NEW_DOC_RE.test(text)) return false;
  if (title && squash(title) === squash(prior.title)) return true;
  if (content && !comesFrom(prior.content, content)) return false;
  if (!REVISE_RE.test(text)) return false;
  const flat = squash(text);
  const named =
    stageTimes(prior.content).some((s) => flat.includes(squash(stageLabel(s.key)))) ||
    headings(prior.content).some((h) => h.key.length >= 3 && flat.includes(h.key.slice(0, 4)));
  return named || DOC_PART_RE.test(text);
};

/**
 * 쓴 글이 앞 문서의 새 판인가(고칠 곳을 가리키지 않은 「한 장으로 줄여 줘」도 본다). 제목이 같거나, 고치라는 말에 같은 종류의 글을 앞 문서에서 옮겨 썼으면 그렇다.
 * 새 판에는 종류별 항목을 채우지 않는다: 한 장으로 줄인 수업안에 검토가 네 절을 더했다(2026-12-29 ch-14b).
 */
export const revisesDoc = (message, prior, { title = "", content = "" } = {}) => {
  if (!prior?.content || NEW_DOC_RE.test(String(message || ""))) return false;
  if (squash(title) === squash(prior.title)) return true;
  return contractFor({ title })?.id === contractFor({ title: prior.title })?.id && REVISE_RE.test(String(message || "")) && comesFrom(prior.content, String(content || ""));
};

/** 고쳐 달라는 말이 문서에 있는 낱말로 고칠 곳을 가리키는가(「지식 3문항을 빼고 적용 2문항을 늘려 줘」). 되돌림처럼 틀려도 한 번 더 묻는 데서 그치는 곳에만 쓴다. */
const POINTS = 2;
export const pointsIntoDoc = (message, prior) => {
  if (!prior || NEW_DOC_RE.test(String(message || ""))) return false;
  if (isDocEdit(message, prior)) return true;
  // 조사가 붙은 말(「기준만」·「설계랑」)도 같은 낱말로 보게 앞 두 글자로 견준다(ch-22b).
  const stems = (text) => new Set([...wordsOf(text)].map((word) => word.slice(0, 2)));
  const own = stems(prior.content);
  return REVISE_RE.test(String(message || "")) && [...stems(message)].filter((stem) => own.has(stem)).length >= POINTS;
};

/** 앞 문서를 고치라는 말일 수 있는가. 새로 넣을 것은 문서에 없는 낱말이라 pointsIntoDoc이 놓친다(「성취기준 번호랑 예상 정답률도 넣어 줘」, ch-21c). */
export const mayEditDoc = (message, prior) => Boolean(prior) && !NEW_DOC_RE.test(String(message || "")) && REVISE_RE.test(String(message || ""));

// 제목에서 번호·시간·문장부호를 떼어 같은 부분인지 견준다("## 전개 3: 토의 (15분)" = "### 전개 3 토의 (10분)").
const headingKey = (line) =>
  squash(
    line
      .replace(/^#+\s*/, "")
      .replace(/\([^)]*\)/g, "")
      .replace(/\d+\s*분/g, "")
      .replace(/[\d.:·\-–—|*_`~"'“”‘’]/g, "")
  );

const headings = (content) =>
  String(content || "")
    .split("\n")
    .filter((line) => /^#{1,4}\s+\S/.test(line))
    .map((line) => ({ text: line.replace(/^#+\s*/, "").trim(), key: headingKey(line) }))
    .filter((h) => h.key.length >= 2);

/** 요청에 적힌 단계별 목표 시간("전개 3 토의는 10분으로"). 단계 이름 뒤 숫자 없는 8자 안의 'N분'. */
const askedMinutes = (request, keys) => {
  const flat = squash(request);
  const asked = new Map();
  for (const key of keys) {
    const label = squash(stageLabel(key));
    const at = flat.indexOf(label);
    if (at < 0) continue;
    const after = flat.slice(at + label.length);
    // "전개 3"을 찾을 때 "전개 30분"의 앞부분을 잡지 않게 바로 뒤가 숫자면 건너뛴다.
    if (/^\d/.test(after) && /\d$/.test(label) === false) continue;
    const m = after.match(/^[^\d]{0,8}?(\d{1,3})분/);
    asked.set(key, m ? Number(m[1]) : null);
  }
  return asked;
};

const NEAR = 14;
/** 따옴표 이름 바로 뒤에 빼 달라는 말이 오는 것. */
const askedToDrop = (request) =>
  quotedNames(request).filter((name) => DROP_RE.test(request.slice(request.indexOf(name) + name.length).slice(0, NEAR)));
/** 「- **목적**: …」처럼 이름을 붙인 줄의 이름. */
const labelsOf = (content) => [...String(content || "").matchAll(/^\s*[-*]\s+(?:\*\*)?([^:*\n]{2,20})(?:\*\*)?\s*:/gm)].map(([, label]) => label.trim());

/** 빼 달라는 항목이 앞 문서에 없자 다른 줄을 대신 뺐는가(2026-12-26 teacher 8차: 없던 「기대 효과」 대신 「목적」을 뺌). */
const droppedInstead = (prior, content, request) => {
  const absent = askedToDrop(request).filter((name) => !squash(prior).includes(squash(name)));
  if (!absent.length) return [];
  const left = new Set(labelsOf(content));
  const lost = labelsOf(prior).filter((label) => !left.has(label));
  if (!lost.length) return [];
  return [`빼 달라는 「${absent.join("」, 「")}」 항목은 앞 문서에 없었는데 「${lost.join("」, 「")}」 줄이 빠졌습니다. 대신 뺀 것이면 되살리고, 그 항목은 없었다고만 알리세요.`];
};

/**
 * 앞 문서와 고친 문서를 견준다.
 * @returns {{ changes: {label:string, from:number, to:number}[], problems: string[] }}
 */
export const editCheck = ({ prior, content, request }) => {
  const before = stageTimes(prior?.content);
  const after = new Map(stageTimes(content).map((s) => [s.key, s.minutes]));
  const changes = before
    .filter((s) => after.has(s.key) && after.get(s.key) !== s.minutes)
    .map((s) => ({ key: s.key, label: stageLabel(s.key), from: s.minutes, to: after.get(s.key) }));
  const problems = [];

  // 요청이 말한 단계만 바뀌어야 한다. 목표 시간을 말한 단계는 그 값, 말하지 않은 단계가 하나뿐이면
  // 그 단계가 나머지를 받는다("남는 5분은 정리에"). 요청이 단계를 하나도 말하지 않았으면 시간은 그대로다.
  if (before.length) {
    const asked = askedMinutes(request, before.map((s) => s.key));
    const named = [...asked.keys()];
    const explicit = named.filter((k) => asked.get(k) !== null);
    const open = named.filter((k) => asked.get(k) === null);
    const beforeOf = new Map(before.map((s) => [s.key, s.minutes]));
    const expected = new Map();
    for (const k of explicit) expected.set(k, asked.get(k));
    if (explicit.length && open.length === 1) {
      const moved = explicit.reduce((acc, k) => acc + (beforeOf.get(k) - asked.get(k)), 0);
      expected.set(open[0], beforeOf.get(open[0]) + moved);
    }
    const complete = named.length === 0 || expected.size === named.length;
    for (const s of before) {
      if (!after.has(s.key)) continue;
      const got = after.get(s.key);
      if (expected.has(s.key)) {
        if (got !== expected.get(s.key)) {
          problems.push(`${stageLabel(s.key)}: 요청대로면 ${expected.get(s.key)}분인데 ${got}분입니다.`);
        }
      } else if (complete && !named.includes(s.key) && got !== s.minutes) {
        problems.push(`${stageLabel(s.key)}: 요청하지 않았는데 ${s.minutes}분 → ${got}분으로 바뀌었습니다.`);
      }
    }
  }

  // 요청하지 않은 부분이 통째로 빠졌는가.
  const text = String(request || "");
  const flat = squash(text);
  const nextKeys = headings(content).map((h) => h.key);
  for (const h of headings(prior?.content)) {
    const kept = nextKeys.some((k) => k === h.key || k.includes(h.key) || h.key.includes(k));
    if (kept) continue;
    if (DROP_RE.test(text) && flat.includes(h.key.slice(0, 4))) continue;
    problems.push(`앞 문서의 「${h.text}」 부분이 없어졌습니다.`);
  }

  problems.push(...droppedInstead(prior?.content, content, text));

  // 확인되지 않은 점을 알리던 문장이 말없이 빠졌는가(#714). 고친 문서가 앞 문서보다 확정된 것처럼 읽힌다.
  if (!(DROP_RE.test(text) && /(확인|유보|단서|문구|안내)/.test(text))) {
    const next = squash(content);
    for (const sentence of hedgeSentences(prior?.content)) {
      const key = squash(sentence);
      if (next.includes(key.slice(0, 14)) || next.includes(key.slice(-14))) continue;
      problems.push(`앞 문서에서 확인되지 않은 점을 알리던 문장이 빠졌습니다("${clipSentence(sentence)}"). 요청하지 않았고 이번에 확인된 것도 아니면 그대로 두세요.`);
    }
  }

  const stale = leftoverLine(leftoverValues({ prior: prior?.content, next: content, request: text }));
  if (stale) problems.push(stale);

  const a = String(prior?.content || "").length;
  const b = String(content || "").length;
  if (a >= 800 && b < a * 0.8 && !SHORTEN_RE.test(text) && !DROP_RE.test(text)) {
    problems.push(`앞 문서 ${a.toLocaleString("ko-KR")}자가 ${b.toLocaleString("ko-KR")}자로 줄었습니다. 요청하지 않은 내용(예시·기록·평가)이 빠졌는지 보세요.`);
  }
  return { changes, problems: problems.slice(0, 6) };
};

// 확인하지 못한 점·초안이라는 점을 알리는 말.
const HEDGE_RE = /(확인되지\s*않|확인하지\s*못|확인이\s*필요|확인\s*필요|점검이\s*필요|확인해\s*(?:주세요|보세요)|초안입니다|초안이며|제안이며|제안입니다|추정|가정(?:했|한|하고)|알\s*수\s*없|미정|정해지지\s*않)/;

/** 앞 문서에서 확인되지 않은 점을 알리는 문장들(한 줄 안에서 문장 단위). */
export const hedgeSentences = (content) =>
  String(content || "")
    .split("\n")
    .flatMap((line) => line.replace(/^[#>*\-\s\d.]+/, "").split(/(?<=[.!?。])\s+(?=\S)/))
    .map((one) => one.trim())
    .filter((one) => one.length >= 8 && HEDGE_RE.test(one))
    .slice(0, 8);

const clipSentence = (text) => (text.length > 40 ? `${text.slice(0, 40)}…` : text);

const PARTIAL = 0.5;
/** 앞 문서에 없던 줄만. 절반 넘게 바뀌었으면 새로 쓴 글이라 null(전체를 본다). */
export const addedText = (prior, content) => {
  const before = new Set(String(prior || "").split("\n").map((line) => line.trim()));
  const lines = String(content || "").split("\n").filter((line) => line.trim());
  const added = lines.filter((line) => !before.has(line.trim()));
  return added.length > lines.length * PARTIAL ? null : added.join("\n");
};
/** 앞 문서에서 그대로 온 줄(added에 없는 줄)을 after가 하나라도 바꿨는가. */
export const touchesKept = (content, added, after) => {
  const mine = new Set(added.split("\n"));
  const next = new Set(String(after || "").split("\n").map((line) => line.trim()));
  return String(content || "").split("\n").some((line) => line.trim() && !mine.has(line) && !next.has(line.trim()));
};

/** 바뀐 단계 시간을 한 줄로. 없으면 빈 문자열. */
export const changeLine = (changes) =>
  changes.length ? `앞 문서와 달라진 단계 시간: ${changes.map((c) => `${c.label} ${c.from}→${c.to}분`).join(", ")}.` : "";
