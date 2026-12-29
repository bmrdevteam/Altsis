/**
 * 초안 자체 검토. 에이전트가 문서·활동 초안을 만들면 한 번 더 읽고, 지어낸 사실·요청과 어긋난 곳·
 * 맞춤법·빠진 요소를 고쳐 다시 쓴다. 고칠 곳이 없으면 그대로 둔다.
 * 검토가 실패하거나 답의 모양이 이상하면 원래 초안을 그대로 쓴다(검토 때문에 답이 망가지지 않게).
 */

import {
  docSpec,
  hangulShare,
  englishNameLines,
  instructionLeaks,
  lessonTimingGap,
  periodMinutes,
  placeholderLines,
  requestLanguage,
  unusedRecords,
  writtenIn,
} from "../core/docContracts.js";
import { draftFlags, droppedGivenValues, hasDraftFlags } from "../core/draftChecks.js";
import { particle } from "../core/particle.js";
import { addedText, changeLine, touchesKept } from "../core/draftEdit.js";
import { reworksGiven, settledExcerpt, settledTexts } from "../core/givenMaterial.js";
import { lessonsIn } from "../core/lessonSpan.js";
import { reviewedText } from "../core/reviewEdits.js";
import { proseField } from "../core/webPage.js";
import { say } from "../core/say.js";

const MIN_REVIEW_CHARS = 80;
const SOURCE_CHARS = 4000;
// 붙여 넣은 자료가 든 요청도 끝까지 본다. 2,000자에서 자르면 뒤쪽 자료로 쓴 값을 근거 없다고 지운다(#2852를 고치며 찾음).
const REQUEST_CHARS = 12000;

/** 이번 턴에 도구로 읽은 자료(조각 목록)를 검토에 넘길 만큼만 자른다. */
// 초안을 만든 도구의 결과에는 초안 자신이 들어 있어 근거가 되지 못한다.
const draftFreeEvidence = (evidence) =>
  (Array.isArray(evidence) ? evidence : []).filter((piece) => !String(piece || "").includes('"draft":'));

export const sourceBlock = (evidence) => {
  const pieces = (Array.isArray(evidence) ? evidence : []).map((piece) => String(piece || "").trim()).filter(Boolean);
  if (!pieces.length) return "";
  return `<source>\n${pieces.join("\n").slice(0, SOURCE_CHARS)}\n</source>`;
};
const MAX_REVIEW_CHARS = 20000;

const REVIEW_SYSTEM = [
  "당신은 학교 문서 검토자입니다. 사용자의 요청과 초안 본문을 읽고 아래만 고칩니다.",
  "1) <request>, <source>(이번에 조회한 자료), <settled>(앞 대화와 첨부 파일) 어디에도 없는 학교·사람에 관한 사실(행사 날짜·시각, 수업 요일·교시·시각·교실, 사람 이름, 연락처, 인원 수)을 확정된 것처럼 쓴 곳 → 그 값을 지우거나 '추후 안내'로 바꿉니다. 단계별 시간 배분(도입 5분 등)이나 교과 지식은 이 1)의 대상이 아닙니다. <told>는 이 초안과 함께 사용자에게 보이는 답입니다. 답이 문서에 적었다고 알린 값(담당자·날짜·금액)은 지우거나 바꾸지 않아 답과 문서가 같은 말을 하게 합니다.",
  "2) 요청과 어긋난 곳. 3) 맞춤법·띄어쓰기·어색한 문장. 4) 같은 말 반복.",
  "5) <missing>의 항목은 빠진 것이 확인된 항목입니다. 요청·자료에 있는 내용으로 채우고 fixes에 셉니다. 요청·자료에 없는 사실(연락처, 신청 방법, 사람 이름)이 있어야 채울 수 있는 항목은 새로 만들지 않고, '(추후 안내)' 같은 자리표시 줄도 넣지 않습니다.",
  "6) <signature>가 있을 때만 발행일과 발신(학교 이름)을 씁니다. 발행일은 <signature>의 날짜를 그대로 씁니다. 발행일은 쓰는 날일 뿐이라 「일시」 항목의 값으로 쓰지 않습니다. 학교장 성명은 모르면 '○○학교장'처럼 학교 이름까지만 씁니다. <signature>가 없으면 발행일·발신 줄을 넣지 않습니다.",
  "7) <today>는 날짜 계산에만 씁니다(해가 없는 날짜는 오늘에 가까운 해). 계속 다시 쓰는 문서(수업 계획안 등)에 오늘 날짜를 넣지 않습니다.",
  "8) 본문의 언어는 <language>를 따릅니다. en이면 영어로 쓰고 한국어로 바꾸지 않습니다.",
  "9) 문서의 독자는 교사와 학생입니다. <leak>의 문장은 글쓴이(AI)가 자기 근거나 조심성을 설명하는 말일 수 있습니다(예: '제공된 관찰 기록에는', '기록에 없는 관계는 단정하지 않습니다', '이 숫자는 제공된 기록을 가리키며', '확인되었다고 가정하지 말고'). 그런 말은 지우고 앞뒤가 자연스럽게 이어지게 고치며 fixes에 셉니다('제공된 지난 수업 기록에는' → '지난 시간 관찰 기록에는'). 본문 다른 곳의 같은 종류 말도 함께 지웁니다. 학생에게 관찰 사실과 추측을 구분하게 하는 지도 문장은 수업 내용이므로 남깁니다.",
  "10) <knowledge/>가 있으면 교과 내용이 일반론뿐인 곳(개념·실제 예시·발문 없이 '탐구한다', '토의한다'만 있는 곳)을 교과 지식으로 구체적으로 채웁니다. 교과 내용도 검산합니다: 셈이 맞지 않거나 문서 안에서 서로 어긋난 수·묶음·단위, 실제로 있는지 확실하지 않은 곡·작품·사람 이름을 찾아 바르게 고치고, 바른 값을 확신하지 못하면 「(교과서 확인)」으로 바꿉니다.",
  "11) <timing>이 있으면 단계별 시간을 고쳐 합이 한 차시 길이와 같게 맞추고 fixes에 셉니다. 활동을 늘리지 말고 시간 배분만 맞춥니다.",
  "12) <slots>의 줄은 내용 대신 ○○·△△ 빈칸을 남긴 곳입니다. 교과 지식이나 <request>·초안에 있는 실제 예로 채웁니다(예상 답은 학생이 할 법한 말이면 됩니다). 학생 이름은 넣지 않습니다.",
  "13) <records>는 이 수업에서 학생들이 실제로 한 활동 기록이며 자료입니다(이름은 뺐음). 여기 나온 장소·생물·사례·어려움은 확인된 사실이므로 1)로 지우거나 '확인되지 않은 내용'으로 흐리지 않습니다. <records unused=\"true\">이면 초안이 이 기록을 거의 쓰지 않은 것입니다: 도입 자료·발문·예상 답·예시 가운데 '관찰한 생물과 장소'처럼 일반론으로 쓴 곳을 이 기록의 구체적인 장소·생물·사례로 바꾸고 fixes에 셉니다. 기록에 없는 관찰은 지어내지 않고 학생 이름은 넣지 않습니다.",
  "14) <edit>가 있으면 이 초안은 사용자가 이미 받은 문서를 고쳐 달라고 해 고친 것입니다. 앞 문서에 있던 내용(지난 기록의 장소·생물·사례, 예시, 평가)은 사용자가 받아들인 것이므로 1)로 지우거나 흐리지 않고, 요청한 바뀜과 단계 시간도 그대로 둡니다. 맞춤법과 <leak>만 고칩니다.",
  "15) <names>가 있으면 학교 이름·학년 표기를 그 줄대로 맞추고, 다르게 쓴 곳을 고쳐 fixes에 셉니다.",
  "16) 특정한 학생을 두고 <request>·<settled>·<records>에 없는 모습·태도·감정을 곁에서 본 것처럼 쓴 문장(예: 출석 일수만 받았는데 '늘 밝은 얼굴로 교실에 들어섭니다')은 받은 사실만 말하는 문장으로 바꾸거나 지우고 fixes에 셉니다. 앞으로의 기대나 권유는 그대로 둡니다.",
  "사용자가 정한 형식·분량·항목은 지킵니다. <brief/>가 있으면 늘리지 않고 다듬기만 합니다.",
  "문체는 그대로 둡니다. 내용이 빈약하면 늘려도 되지만 같은 말을 되풀이해 늘리지 않습니다.",
  '답은 JSON 하나만 씁니다. 고칠 곳이 없으면 {"fixes":0}. 있으면 {"fixes":고친 곳 수,"notes":["무엇을 고쳤는지 짧게"],"edits":[{"find":"초안에서 글자 그대로 옮긴 부분","replace":"바꿀 글"}]}.\nedits에는 바뀌는 줄만 넣고 본문 전체를 다시 쓰지 않습니다. find는 초안에 한 번만 나오게 앞뒤 글자를 넣어 잡고, 줄을 더할 때는 앞줄을 find로 잡아 replace에 그 줄과 새 줄을 씁니다. 언어를 통째로 바꿀 때만 edits 대신 "content":"고친 전체 본문"을 씁니다.',
].join("\n");

/** 겪은 일의 기록으로 쓴 글에만 싣는 할 일(2026-12-28 chain2 ch-16d: 기록에 없는 장면을 우리 반이 본 일처럼 적음). */
const LIVED =
  "<lived>\n사용자가 실제로 겪은 일의 기록으로 쓴 글입니다. 그때 보거나 했거나 느낀 일처럼 쓴 문장 가운데 <request>·<settled>에서 사용자가 준 기록에 없는 것은, 언제나 맞는 설명으로 바꿔 쓰거나 지우고 fixes에 셉니다.\n</lived>";

/** 검토가 본문 언어를 바꿨는가. 검토는 고치는 일이지 번역하는 일이 아니다. */
export const languageChanged = (before, after) => {
  const a = hangulShare(before);
  const b = hangulShare(after);
  return a !== null && b !== null && Math.abs(a - b) > 0.4;
};

const askField = (spec) =>
  spec.ask.length
    ? { ask: spec.ask, ...(spec.language === "en" && spec.askKo?.length ? { askKo: spec.askKo } : {}), language: spec.language }
    : {};
const askOnly = (spec) => (spec.ask.length ? { fixes: 0, notes: [], ...askField(spec) } : null);

/** 검토할 본문이 있는 초안인가. 문서는 본문, 활동은 설명을 본다. */
export const reviewTarget = (draft) => {
  // 웹 문서(HTML 코드)는 글 검토로 고치지 않는다(core/webPage.js proseField).
  const field = proseField(draft);
  if (!field) return null;
  const text = typeof draft[field] === "string" ? draft[field] : "";
  if (text.trim().length < MIN_REVIEW_CHARS || text.length > MAX_REVIEW_CHARS) return null;
  return { field, text };
};

const jsonFrom = (raw) => {
  const text = String(raw || "")
    .replace(/^```(?:json|alter)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
};

/**
 * 모델 답을 검토 결과로 읽는다. 고친 본문이 원래보다 지나치게 짧거나 길면 받아들이지 않는다.
 * @returns {{ fixes: number, notes: string[], content: string|null } | null}
 */
export const parseReview = (raw, original, language, { whole = false } = {}) => {
  const data = jsonFrom(raw);
  if (!data || typeof data !== "object") return null;
  const fixes = Number.isInteger(data.fixes) ? data.fixes : Number.parseInt(data.fixes, 10);
  if (!Number.isFinite(fixes) || fixes < 0) return null;
  if (fixes === 0) return { fixes: 0, notes: [], content: null };
  const content = reviewedText(data, String(original || ""), { whole }).trim();
  const base = String(original || "").trim().length;
  if (!content || content.length < base * 0.6 || content.length > base * 3 + 600) return null;
  if (content === String(original || "").trim()) return { fixes: 0, notes: [], content: null };
  // 검토는 번역하지 않는다. 다만 초안이 요청한 언어와 다르게 쓰였으면 요청한 언어로 바로잡는 것은 받는다.
  if (languageChanged(original, content) && !(language && writtenIn(content, language))) return null;
  const notes = (Array.isArray(data.notes) ? data.notes : [])
    .map((note) => String(note || "").replace(/\s+/g, " ").trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 5);
  return { fixes: Math.min(fixes, 50), notes, content };
};

/**
 * 초안을 한 번 검토해 고친 초안과 검토 기록을 돌려준다. 검토할 수 없으면 원래 초안을 그대로 준다.
 * @param {{ draft: object, request: string, generate: Function, emit?: Function }} params
 */
export const reviewDraft = async ({ draft, request, generate, emit = () => {}, facts = {} }) => {
  const target = reviewTarget(draft);
  if (!target) return { draft, review: null };
  // 문서는 종류별 계약으로 빠진 항목을 먼저 코드가 찾아 검토에 넘긴다(무엇을 고칠지 검토자가 짐작하지 않게).
  // 사양이 언어·짧은 요청·서명 여부를 함께 정한다. 사실이 필요한 항목은 검토가 아니라 사용자에게 묻는다.
  const spec =
    draft.kind === "document"
      ? docSpec({ title: draft.title, request, content: target.text, schoolName: facts.schoolName })
      : { contract: null, language: requestLanguage(request), brief: false, signed: false, missing: [], ask: [] };
  const { contract } = spec;
  // 준 글을 고쳐 쓴 문서에는 그 글에 없던 항목을 채워 넣지 않는다(「나머지는 같아」인데 목적·대상이 새로 생겨 답과 카드가 달라짐).
  const edit = facts.edit && typeof facts.edit === "object" ? facts.edit : null;
  // 앞 문서를 조금 고친 초안은 새로 들어간 줄만 본다. 나머지는 만들 때 검토했다. 다시 검토하자 「나머지는 그대로」인 문장까지
  // 다듬고, 세 줄을 더하는 데 문서 하나를 새로 쓰는 만큼 걸렸다(2026-12-26 fix76). 절반 넘게 바뀌었으면 null이라 전체를 본다.
  const part = facts.prior && draft.kind === "document" ? addedText(facts.prior, target.text) : null;
  const seen = part ?? target.text;
  const revised = Boolean(facts.revised || part !== null);
  const missing = revised || reworksGiven(request, target.text) ? [] : spec.missing;
  const leaks = draft.kind === "document" ? instructionLeaks(seen) : [];
  // 고친 초안의 단계 시간은 사용자가 정한 것이다. 검토가 합을 맞춘다며 다시 바꾸지 않게 시간 점검을 하지 않는다.
  const timing =
    contract?.id === "lesson-plan" && !spec.brief && !edit && lessonsIn(target.text).size < 2 // 여러 차시 문서는 단계 시간이 차시마다 따로다
      ? lessonTimingGap(target.text, { request, schoolName: facts.schoolName })
      : null;
  // 차시 길이를 아는데 '수업 시간: (추후 안내)'로 비워 둔 머리줄(2026-12-11 9번 재측정).
  const period =
    contract?.id === "lesson-plan" && !spec.brief && part === null && /수업\s*시간[^\n]{0,15}추후\s*안내/.test(target.text)
      ? periodMinutes({ request, schoolName: facts.schoolName })
      : null;
  const slots = contract?.knowledge && !spec.brief && part === null ? placeholderLines(target.text) : [];
  // 지난 수업 기록(classRecordGuard가 읽은 것)은 늘 자료로 넘긴다. 넘기지 않으면 검토가 초안에 쓴 기록의
  // 장소·생물을 '자료에 없는 학교 사실'로 보고 지웠다(2026-12-11 하루 평가 9번: 4,410자 → 3,857자, 일반론만 남음).
  // 초안이 기록을 거의 쓰지 않았으면 unused로 표시해 바꾸게 한다.
  const knownRecords = contract?.knowledge && !spec.brief && Array.isArray(facts.classRecords) ? facts.classRecords : [];
  const recordsUnused = knownRecords.length && part === null ? unusedRecords(target.text, knownRecords).length > 0 : false;
  const names = englishNameLines({
    language: spec.language,
    schoolName: facts.schoolName,
    request,
    title: draft.title,
    content: target.text,
  });
  const factLines = [
    facts.today ? `<today>\n${facts.today}\n</today>` : "",
    spec.signed && facts.schoolName
      ? `<signature>\n소속 학교: ${facts.schoolName}${facts.issueDate ? `\n발행일: ${facts.issueDate}` : ""}\n</signature>`
      : "",
    `<language>${spec.language}</language>`,
    names.length ? `<names>\n${names.join("\n")}\n</names>` : "",
    spec.brief ? "<brief/>" : "",
    contract?.knowledge && !spec.brief && !revised ? "<knowledge/>" : "",
    facts.lived ? LIVED : "",
  ]
    .filter(Boolean)
    .join("\n");
  // 코드가 볼 수 있는 것이 모두 깨끗하면 검토 모델을 부르지 않는다(이음오피스 아이디어 7: 비용).
  // 교과 내용 문서(knowledge)는 일반론 채우기가 검토의 몫이라 늘 검토한다. 발신·발행일은 검토 뒤 코드(withSender)가 넣는다.
  const settled = settledTexts(facts.settled);
  const flags = draftFlags({
    text: seen,
    sources: [request, ...settled, draft.title, facts.today, facts.issueDate, facts.schoolName, ...draftFreeEvidence(facts.evidence), ...knownRecords],
  });
  const needsModel =
    missing.length ||
    leaks.length ||
    timing ||
    period ||
    slots.length ||
    recordsUnused ||
    names.length ||
    (contract?.knowledge && !spec.brief && part === null) ||
    hasDraftFlags(flags) ||
    facts.wrong?.length ||
    facts.lived;
  if (!needsModel && facts.staticGate !== false) {
    emit("step", { message: "검토 · 규칙 검사 통과" });
    return { draft, review: { fixes: 0, notes: [], checked: "static", ...askField(spec) } };
  }
  emit("step", { message: "초안을 검토하는 중..." });
  let raw = "";
  try {
    const turn = await generate({
      systemInstruction: REVIEW_SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            `<request>\n${String(request || "").slice(0, REQUEST_CHARS)}\n</request>`,
            factLines,
            missing.length ? `<missing>\n${contract.name}에 빠진 항목: ${missing.join(", ")}\n</missing>` : "",
            sourceBlock(facts.evidence),
            facts.told ? `<told>\n${String(facts.told).slice(0, SOURCE_CHARS)}\n</told>` : "",
            settled.length ? `<settled>\n${settledExcerpt(facts.settled)}\n</settled>` : "",
            leaks.length ? `<leak>\n${leaks.join("\n")}\n</leak>` : "",
            // 코드가 찾은 의심 값. 1)·5) 판단을 돕는다(자료에 있으면 그대로 둔다).
            flags.unsourced.length ? `<unsourced>\n요청·자료에서 찾지 못한 값: ${flags.unsourced.join(", ")}\n</unsourced>` : "",
            facts.wrong?.length ? `<wrong>\n코드가 셈해 틀린 것이 확인된 곳입니다. 본문에서 고치고 fixes에 셉니다: ${facts.wrong.join("; ")}\n</wrong>` : "",
            flags.empty.length ? `<empty>\n내용이 빈 칸: ${flags.empty.join(", ")}\n</empty>` : "",
            knownRecords.length
              ? `<records${recordsUnused ? ' unused="true"' : ""}>\n${knownRecords.join("\n")}\n</records>`
              : "",
            slots.length ? `<slots>\n${slots.join("\n")}\n</slots>` : "",
            timing ? `<timing>\n단계 시간 합 ${timing.sum}분, 한 차시 ${timing.total}분\n</timing>` : "",
            period ? `<timing>\n한 차시 ${period}분. '수업 시간: (추후 안내)'를 ${period}분으로 씁니다.\n</timing>` : "",
            edit || part !== null
              ? `<edit>\n앞서 만든 문서를 사용자 요청으로 고친 초안입니다.${changeLine(edit?.changes || []) ? ` ${changeLine(edit?.changes || [])}` : ""}${part !== null ? `\n새로 넣거나 바꾼 줄은 다음뿐입니다. 이 줄만 고칩니다:\n${part}` : ""}\n</edit>`
              : "",
            `<draft>\n${target.text}\n</draft>`,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
      tools: [],
      toolChoice: "none",
      forceFinal: true,
    });
    if (turn === null) return { draft, review: askOnly(spec) };
    raw = turn?.text || "";
  } catch {
    emit("step", { message: "검토를 건너뛰었어요" });
    return { draft, review: askOnly(spec) };
  }
  const result = parseReview(raw, target.text, spec.language, { whole: Boolean(timing) }); // 시간 배분은 몇 줄만 바뀌면 합이 다시 어긋난다
  if (!result) {
    emit("step", { message: "검토 · 그대로 두었어요" });
    return { draft, review: { fixes: 0, notes: [], ...askField(spec) } };
  }
  if (!result.fixes || !result.content) {
    emit("step", { message: "검토 · 고칠 곳 없음" });
    return { draft, review: { fixes: 0, notes: [], ...askField(spec) } };
  }
  // 요청이나 앞 대화에서 준 날짜·시각을 검토가 지웠으면 그 검토는 받지 않는다(값을 다른 꼴로 썼을 뿐인 초안이 맞다).
  if (droppedGivenValues({ request: [request, ...settled].join("\n"), before: target.text, after: result.content }).length || (part !== null && touchesKept(target.text, part, result.content))) {
    emit("step", { message: "검토 · 그대로 두었어요" });
    return { draft, review: { fixes: 0, notes: [], ...askField(spec) } };
  }
  emit("step", { message: say("say.step.reviewFixed", { n: result.fixes }).text });
  return {
    draft: { ...draft, [target.field]: result.content },
    review: {
      fixes: result.fixes,
      notes: result.notes,
      ...(missing.length ? { missing } : {}),
      ...askField(spec),
    },
  };
};

/**
 * 초안에 넣을 사실이 빠졌을 때 답 끝에 붙일 한 문장. 본문에 자리표시를 넣는 대신 사용자에게 묻는다.
 * @param {{ ask?: string[], language?: string } | null} review
 */
export const askLineFor = (review, { reply } = {}) => {
  // 답의 언어(reply)가 문서 언어보다 앞선다. 한국어로 부탁한 영어 문서의 답 끝에 영어 문장이 붙었다(#777).
  const language = reply || review?.language;
  const korean = language !== "en" && Array.isArray(review?.askKo) && review.askKo.length ? review.askKo : null;
  const items = (korean || (Array.isArray(review?.ask) ? review.ask : [])).filter(Boolean);
  if (!items.length) return "";
  if (language === "en") {
    return `If you send me the ${items.join(" and ")}, I'll add ${items.length > 1 ? "them" : "it"} to the document.`;
  }
  const last = items[items.length - 1];
  const head = items.slice(0, -1);
  const joined = head.length
    ? `${head.join(", ")}${particle(head[head.length - 1], "과/와")} ${last}`
    : last;
  return `${joined}${particle(last, "을/를")} 알려 주시면 문서에 넣어 드릴게요.`;
};
