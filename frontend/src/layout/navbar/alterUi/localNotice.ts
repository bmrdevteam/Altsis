/**
 * 화면이 대화에 넣는 「로컬 안내 말풍선」(초안을 반영했다·넣을 곳이 없다 등)의 종류를 한곳에 모은다.
 *
 * 이 글은 두 곳에 쓰인다.
 * - 기록: 말풍선의 `content`에 한국어 문장으로 남아 Alter(모델)에 가는 대화 기록에 들어간다.
 *   Alter 쪽 판별 코드와 평가 세트가 한국어 글자를 보므로 `noticeHistory`의 글은 글자 하나 바꾸지 않는다.
 * - 화면: 말풍선의 `notice`(종류와 값)를 보는 사람의 화면 언어로 그린다(`noticeScreen`, 사전 `alter:local.*`).
 *   한국어 화면 문장은 기록 문장과 같은 글자다(localNotice.test.ts가 종류마다 맞춰 본다).
 *
 * `notice`는 화면에만 있고 서버에 저장하지 않는다. 사라져도 `content`의 한국어 문장이 그대로 보인다.
 * 여기의 한국어 문장은 Alter에 가는 글이라 사전으로 옮기지 않는다(i18n 전환 목록에 넣지 않는 파일).
 */
import i18n from "i18n";
import { particle } from "utils/koParticle";
import { destinationLabel } from "./draftDestination";
import { alterErrorText } from "./alterError";
import { askQuestionText } from "./askCard";
import { hasHangul, koreanScreen, sayPartial, sayText, type TSay } from "./say";

type P = Record<string, any>;

type TNoticeDef = {
  /** 기록에 남는 한국어 문장 */
  ko: (p: P) => string;
  /** 화면 사전 키(`alter:local.` 뒤). 조사·수량으로 갈리면 값에 따라 고른다. 없으면 종류 이름. */
  key?: (p: P) => string;
  /** 화면 문장에 끼울 값. 없으면 받은 값 그대로. */
  vars?: (p: P, word: (key: string, vars?: P) => string) => P;
};

/** 영어 단·복수로 갈리는 문장의 키 */
const byCount = (base: string, n: unknown) => `${base}${Number(n) === 1 ? "One" : "Many"}`;
const dest = (p: P) => (p.dest === "activity" ? "Activity" : "Post");
const boardVars = (p: P, word: (key: string, vars?: P) => string) => ({ board: p.board || word("board") });

const NOTICES = {
  /** 서버·오류가 준 글 그대로(화면에서 만든 문장이 아님). 화면 글이 따로 있으면 `shown`(다른 언어 화면의 오류 문구, alterError.ts). */
  text: { ko: (p) => String(p.text || ""), vars: (p) => ({ text: String(p.text || "") }) },
  generated: { ko: () => "응답을 생성했습니다." },
  moving: {
    ko: (p) => `「${p.board || "보드"}」 ${destinationLabel(p.dest)} 화면으로 이동해 초안을 채울게요.`,
    key: (p) => `moving${dest(p)}`,
    vars: boardVars,
  },
  moveFailed: {
    ko: (p) =>
      `「${p.board || "보드"}」에서 ${destinationLabel(p.dest)} 화면을 열지 못해 초안을 채우지 못했어요. 이 보드에서 만들 권한이 있는지 확인한 뒤, ${destinationLabel(p.dest)} 화면을 열고 초안의 「반영」을 눌러 주세요.`,
    key: (p) => `moveFailed${dest(p)}`,
    vars: boardVars,
  },
  noPlaceHere: {
    ko: () => "지금 화면에는 이 초안을 넣을 곳이 없어 반영하지 않았습니다. 초안을 만든 화면을 연 뒤 다시 눌러 주세요.",
  },
  deckNotPut: { ko: () => "발표에 넣지 못했습니다. 발표가 다 열린 뒤 「발표에 넣기」를 눌러 주세요." },
  deckNotEdited: { ko: () => "발표를 고치지 못했습니다. 발표를 새로 열었으면 다시 부탁해 주세요." },
  sheetNotPut: { ko: () => "시트에 넣지 못했습니다. 시트가 다 열린 뒤 「시트에 넣기」를 눌러 주세요." },
  siteNotPut: { ko: () => "홈페이지에 넣지 못했습니다. 코드나 실행 화면을 닫고 「홈페이지에 넣기」를 눌러 주세요." },
  staleApp: { ko: () => "Altsis가 새로 바뀌어 넣지 못했습니다. 쓰던 것을 저장하고 새로고침한 뒤 다시 넣어 주세요." },
  saveFirst: {
    ko: (p) => `이 새 글의 ${p.what}${particle(p.what, "을/를")} 아직 저장하지 않았습니다. 저장한 뒤 다시 눌러 주세요.`,
    key: (p) => (particle(p.what, "을/를") === "을" ? "saveFirstEul" : "saveFirstReul"),
  },
  appliedSyllabus: {
    ko: (p) => `초안 ${p.n}개 항목을 학습 계획서에 반영했습니다. 내용을 확인·수정한 뒤 저장해 주세요.`,
    key: (p) => byCount("appliedSyllabus", p.n),
  },
  appliedArchive: {
    ko: (p) => `초안 ${p.n}칸을 기록에 반영했습니다. 확인 후 「변경 사항 저장」을 눌러 주세요.`,
    key: (p) => byCount("appliedArchive", p.n),
  },
  appliedDocument: { ko: () => "문서 초안을 에디터에 반영했습니다. 내용을 확인·수정한 뒤 저장해 주세요." },
  appliedActivity: { ko: () => "활동 양식 초안을 에디터에 반영했습니다. 양식·설정을 확인·수정한 뒤 저장해 주세요." },
  appliedFormRefine: { ko: () => "요청한 부분만 에디터에 반영했습니다. 확인한 뒤 저장해 주세요." },
  appliedForm: { ko: () => "양식 초안을 에디터에 반영했습니다. 확인·수정한 뒤 저장해 주세요." },
  multiFileFields: {
    ko: (p) =>
      `파일 칸이 여럿이라(${(p.labels as string[]).map((label) => `「${label || "파일"}」`).join(", ")}) 첨부를 넣지 않았습니다. 알맞은 칸에 직접 올려 주세요.`,
    vars: (p, word) => ({ fields: (p.labels as string[]).map((label) => word("quoted", { name: label || word("file") })).join(", ") }),
  },
  attachFailedReason: {
    ko: (p) => `「${p.name}」 첨부를 넣지 못했습니다: ${p.reason}`,
    // 까닭은 서버 문장이다. 다른 언어 화면에서 옮길 글이 없으면 「다시 올려 주세요」 줄로 보인다.
    key: (p) => (alterErrorText({ message: p.reason, code: p.code }, "") ? "attachFailedReason" : "attachFailedRetry"),
    vars: (p) => ({ name: p.name, reason: alterErrorText({ message: p.reason, code: p.code }, "") }),
  },
  attachFailedRetry: { ko: (p) => `「${p.name}」 첨부를 넣지 못했습니다: 다시 올려 주세요.` },
  attachFailed: { ko: (p) => `「${p.name}」 첨부를 넣지 못했습니다. 파일 칸에 직접 올려 주세요.` },
  attachPut: {
    ko: (p) => `첨부 ${p.n}개를 「${p.field}」 칸에 넣었습니다.`,
    key: (p) => byCount("attachPut", p.n),
  },
  adminFormNotHere: {
    ko: () => "이 초안은 관리자 양식 초안이라 지금 연 활동에는 넣지 않았습니다. 같은 요청을 다시 보내면 이 활동의 초안으로 만듭니다.",
  },
  needConfirm: { ko: () => "확인 없이 양식에 반영할 수 없습니다." },
  openFormFirst: { ko: () => "양식 문서를 연 뒤 초안을 반영할 수 있습니다." },
  formDuplicate: {
    ko: (p) => {
      const name = `「${p.title}」`;
      return `같은 제목의 양식 ${name}${particle(name, "이/가")} 이미 있어 저장하지 않았습니다. 초안 제목을 바꿔 달라고 하거나(예: "제목을 ○○로 바꿔 줘"), 관리자 양식 목록에서 있는 양식을 열어 고쳐 주세요.`;
    },
    key: (p) => (particle(`「${p.title}」`, "이/가") === "이" ? "formDuplicateI" : "formDuplicateGa"),
  },
  formNoPermission: { ko: () => "양식을 만들 권한이 없어 저장하지 않았습니다. 관리자 양식은 학교 관리자만 만들 수 있습니다." },
  formSaveFailed: { ko: () => "양식을 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요." },
  savedNewForm: {
    ko: (p) =>
      `새 양식 「${p.title}」${particle(p.title, "으로/로")} 저장했습니다. 지금 열린 양식은 그대로입니다. 양식 목록에서 새 양식을 열 수 있습니다.`,
    key: (p) => (particle(p.title, "으로/로") === "으로" ? "savedNewFormEuro" : "savedNewFormRo"),
  },
  savedForm: {
    ko: (p) => `양식 「${p.title}」${particle(p.title, "을/를")} 저장했습니다.`,
    key: (p) => (particle(p.title, "을/를") === "을" ? "savedFormEul" : "savedFormReul"),
  },
  gradeSaved: { ko: () => "채점 초안을 저장했습니다. 학생에게는 보이지 않습니다. 확인 후 「평가 확정」을 눌러 주세요." },
  gradeSavedMany: {
    ko: (p) =>
      `${p.n}명 채점 초안을 저장했습니다${Number(p.skipped) > 0 ? ` (${p.skipped}명은 건너뜀)` : ""}. 학생에게는 보이지 않습니다. 확인 후 「평가 확정」을 눌러 주세요.`,
    key: (p) => (Number(p.skipped) > 0 ? "gradeSavedManySkipped" : "gradeSavedMany"),
  },
  evalMoving: {
    ko: (p) => `${p.title ? `「${p.title}」 ` : ""}평가 화면을 열어 초안을 채웁니다. 채운 행을 확인한 뒤 행별 「저장」을 눌러 주세요.`,
    key: (p) => (p.title ? "evalMovingTitled" : "evalMoving"),
  },
  evalApplied: {
    ko: (p) => `초안 ${p.n}칸을 평가 표에 반영했습니다. 아직 저장되지 않았습니다. 확인 후 행별 「저장」을 눌러 주세요.`,
    key: (p) => byCount("evalApplied", p.n),
  },
  evalSaved: { ko: (p) => `초안 ${p.n}칸을 채우고 ${p.saved}명의 평가를 저장했습니다.` },
  evalSavedPartial: {
    ko: (p) =>
      `초안 ${p.n}칸을 채우고 ${p.saved}명을 저장했습니다. ${p.failed}명은 저장하지 못했습니다. 빨간 「저장」이 남은 행을 다시 눌러 주세요.`,
  },
} satisfies Record<string, TNoticeDef>;

export type TLocalNoticeKind = keyof typeof NOTICES;
export type TLocalNotice = { kind: TLocalNoticeKind; params?: P };

/** 안내 한 개. 값의 모양은 종류마다 다르다(위 표의 `p.*`). */
export const notice = (kind: TLocalNoticeKind, params?: P): TLocalNotice => (params ? { kind, params } : { kind });

const defOf = (item: TLocalNotice): TNoticeDef | undefined => NOTICES[item?.kind];
const word = (key: string, vars: P = {}): string => i18n.t(`alter:local.${key}` as "alter:local.board", vars);

/** Alter에 가는 기록 문장(한국어). 여럿이면 한 칸 띄워 잇는다. */
export const noticeHistory = (list: TLocalNotice[]): string =>
  list.map((item) => defOf(item)?.ko(item.params || {}) ?? "").join(" ");

/** 화면에 그리는 문장(화면 언어). */
export const noticeScreen = (list: TLocalNotice[]): string =>
  list
    .map((item) => {
      const def = defOf(item);
      if (!def) return "";
      const p = item.params || {};
      if (item.kind === "text") return String(p.shown ?? def.ko(p));
      const key = def.key ? def.key(p) : item.kind;
      return i18n.t(`alter:local.${key}` as "alter:local.generated", def.vars ? def.vars(p, word) : p);
    })
    .join(" ");

/** 말풍선에 넣을 두 칸: 기록용 한국어 `content`와 화면용 `notice`. */
export const noticeBubble = (...list: TLocalNotice[]) => ({ content: noticeHistory(list), notice: list });

/** 말풍선에 보일 글. 로컬 안내면 화면 언어로, 아니면 저장된 글 그대로(옛 메시지 포함). */
export const shownContent = (msg: { content: string; notice?: TLocalNotice[] | null; contentSay?: TSay[] | null; ask?: { id?: string; question?: string; i18n?: { question?: TSay } } | null }): string => {
  if (msg.notice?.length) return noticeScreen(msg.notice);
  // 본문이 시스템이 만든 되묻기 질문 그대로면(도구의 대상 되묻기·모드 넘김 물음) 다른 언어 화면에서는 그 종류의 글로 보인다.
  if (!koreanScreen() && msg.ask?.question && msg.content.trim() === msg.ask.question.trim()) return askQuestionText({ ...msg.ask, question: msg.ask.question });
  return resultScreen(msg.content, msg.contentSay);
};

/**
 * 본문이 확인 카드 결과 글(서버가 지은 한국어 문장)일 때 다른 언어 화면에 보일 글. 서버가 줄마다 종류와 값을 준다
 * (backend core/say.js의 savedSay). 한국어 화면과 종류가 없는 글(Alter의 답·옛 대화)은 본문 그대로다.
 */
const resultScreen = (content: string, says?: TSay[] | null): string => {
  if (koreanScreen() || !Array.isArray(says) || !says.length) return content;
  const lines = says.map(resultLine).filter(Boolean);
  if (!lines.length) return content;
  return lines.length === 1 ? lines[0] : lines.map((line, i) => `${i + 1}. ${line}`).join("\n");
};

/** 결과 한 줄. 저장 뒤 확인되지 않았으면(say.check) 그 사실을 같은 줄에 잇는다 — 다른 언어 화면에서도 빠지지 않는다. */
const resultLine = (say: TSay): string => {
  const line = sayText(say);
  const check = say?.check === "failed" ? i18n.t("alter:say.check.unconfirmed") : say?.check === "error" ? i18n.t("alter:say.check.unchecked") : "";
  return line && check ? `${line} ${check}` : line;
};

/**
 * 다른 언어 화면의 결과 글이 서버 글을 다 옮기지 못했을 때(다시 읽은 값·확인되지 않은 까닭·저장하지 못한 까닭 — say.more)
 * 펼쳐 볼 원문. 다 옮겼거나 본문을 그대로 보이는 화면이면 빈 글자.
 */
export const resultOriginal = (msg: { content: string; notice?: TLocalNotice[] | null; contentSay?: TSay[] | null }): string => {
  const says = msg.contentSay;
  if (koreanScreen() || msg.notice?.length || !Array.isArray(says) || !says.some((say) => sayText(say))) return "";
  return says.some(sayPartial) && hasHangul(msg.content) ? msg.content : "";
};

/**
 * 대화 머리 제목. 아직 제목이 없는 새 대화는 상태에 `"새 대화"`로 두고(저장 제목과 견주는 값),
 * 그릴 때만 화면 언어로 바꾼다.
 */
export const NEW_CONVERSATION_TITLE = "새 대화";
export const shownConversationTitle = (title: string): string =>
  !title || title === NEW_CONVERSATION_TITLE ? i18n.t("alter:history.newChat") : title;
