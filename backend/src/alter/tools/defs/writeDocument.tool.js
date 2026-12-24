/**
 * 일반 문서 작성. 수업 계획안·안내문·보고서·회의록처럼 학교 양식이나 보드와 상관없는 글을
 * 에이전트가 바로 써서 문서 초안(파일 카드: 미리보기·PDF·마크다운 받기)으로 돌려준다.
 *
 * 2026-12-10 사용 테스트에서 "수업 계획안을 만들고 싶어"가 시간표·출력 양식 설계 스킬(form-draft)로 갔다.
 * 기본 문서를 쓰는 도구가 없어서였다. 저장하지 않으므로 확인 카드가 필요 없다.
 */

import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { isQuestionWithoutWriting, postsToBoard } from "../../routing/rules/intent.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { requestLanguage, writtenIn } from "../../core/docContracts.js";
import { filingFirst } from "../lib/filingGuard.js";
import { pageRecordFirst } from "../lib/pageRecordGuard.js";
import { classRecordFirst } from "../lib/classRecordGuard.js";
import { changeLine, editCheck, isDocEdit, unmarkDoc } from "../../core/draftEdit.js";
import { quoteWith } from "../../core/particle.js";
import { weekendNote } from "../../core/weekendFacts.js";
import { WEB_DOC_TYPE, outsideFiles, webPageFrom, webPageIn } from "../../core/webPage.js";


const TITLE_MAX = 120;

/** 묻기만 한 말에는 문서를 다시 쓰지 않는다. 모델에게 질문에 답하라고 돌려준다. */
const QUESTION_ONLY =
  "사용자는 이번 말에서 글을 쓰거나 고쳐 달라고 하지 않고 묻기만 했습니다. 문서를 다시 쓰지 말고 질문에 답하세요. 받기·옮기기는 이미 있는 카드의 버튼(PDF 받기, 마크다운 받기, 이동해 채우기)으로 합니다.";
const CONTENT_MAX = 20000;
// 웹 문서는 막힌 창(인터넷·바깥 파일 없음)에서 돈다(frontend alterUi/webDoc.ts의 CSP).
const INLINE_WEB_FILES =
  "웹 문서는 인터넷과 바깥 파일을 쓸 수 없는 막힌 창에서 실행됩니다. 바깥 주소의 스크립트·스타일·글꼴을 부르지 말고, fetch·API 연동처럼 바깥과 주고받는 코드도 쓰지 마세요(늘 실패합니다). CSS·JS·데이터를 모두 HTML 한 파일 안에 넣어 write_document를 다시 부르세요. 데이터가 너무 커서 담을 수 없으면 그 사실을 사용자에게 그대로 말하세요.";
// 요청한 언어와 다른 본문은 한 번 돌려보내 다시 쓰게 한다. 프롬프트가 한국어라 저가 모델은 영어 요청에도
// 한국어로 쓰곤 했다(2026-12-11 측정: 영어 조기 하교 안내가 한국어 문서로 나옴).
const WRONG_LANGUAGE =
  "The user asked in English (or asked for English). Rewrite this document in English and call write_document again with the English title and content.";

// 「공지를 게시판에 써 줘」는 보드 글쓰기다. 일반 문서 카드로 만들면 어느 게시판에 올릴지 다시 고르고 새 글 화면으로
// 옮겨 손으로 저장해야 했다(#844 재테스트: 문서 초안 규칙을 막자 모델이 write_document로 같은 문서 카드를 만듦).
export const BOARD_POST_NOT_DOCUMENT =
  "문서 카드를 만들지 않았습니다. 게시판에 글을 써 달라는 말이라 write_post(action create)로 그 보드에 비공개 초안 글을 올리는 확인 카드를 내세요. 사용자가 준 제목 표시(예: [Muse 시험])는 제목에 그대로 두세요. 어느 보드인지 모르면 ask_user로 물으세요.";

/** 보드 글쓰기 도구가 이번 턴에 있고, 보드 글 편집 화면(그 글을 채우는 곳)이 아닐 때만 돌려보낸다. */
const boardPostInstead = (ctx) =>
  ctx.pageContext?.pageType !== "document" &&
  wantsBoardWork(ctx.deps || {}, "board") &&
  postsToBoard(ctx.userMessage ?? ctx.message ?? "");

/** 앞 웹 문서를 고치라는데 HTML이 아닌 본문을 넘겼을 때 한 번 돌려보내는 말. */
const webEditRedo = (title) =>
  `바로 앞에 만든 웹 문서${quoteWith(title, "이/가")} 있는데 HTML 페이지가 아닌 글 문서를 넘겼습니다. 이번 말이 그 앱의 기능·화면을 고치라는 말이면 대화 기록에 있는 그 HTML 전체를 바탕으로 말한 곳만 고친 HTML 한 파일을 같은 제목으로 write_document에 다시 넘기세요. 앱과 상관없는 새 문서가 맞으면 같은 내용으로 다시 부르면 그대로 만듭니다.`;

/** 앞 문서를 고친 본문이 요청과 어긋날 때 한 번 돌려보내는 말. */
const editRedo = (title, problems) =>
  [
    `앞서 만든 문서${quoteWith(title, "을/를")} 고치는 요청인데, 고친 본문이 요청과 다릅니다:`,
    ...problems.map((p) => `- ${p}`),
    "대화 기록에 있는 앞 문서 본문을 그대로 가져와 요청한 곳만 바꾸고, 다른 문단·표·예시·평가와 다른 단계 시간은 그대로 두어 write_document를 다시 부르세요.",
  ].join("\n");

export default defineTool({
  name: "write_document",
  label: "문서 작성",
  description:
    "수업 계획안·안내문·보고서·회의록·편지처럼 일반 문서를 문서 이름과 마크다운 본문으로 써서 미리보기·내려받기 카드로 보여 줍니다. 저장하지 않습니다.",
  input: z
    .object({
      // 길이는 handler가 자른다. 기록 머리 줄을 흉내 낸 긴 제목도 받아서 이름만 남긴다(unmarkDoc).
      title: z.string().min(1).max(TITLE_MAX * 4),
      content: z.string().min(1).max(CONTENT_MAX),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: [
    "문서를 만들어 달라면(수업 계획안·안내문·가정통신문·보고서·회의록·계획서·편지 등) write_document에 문서 이름(title)과 마크다운 본문(content)을 한 번에 써서 넘기세요. 사용자가 정한 형식·분량이 먼저입니다. 정하지 않았으면 문서 종류의 필수 항목을 갖춘 완성본으로 씁니다. 모르는 날짜·장소는 '(추후 안내)'로, 모르는 연락처는 쓰지 않습니다. 대화 답은 한두 문장이면 됩니다. 확인을 묻지 않습니다. 고칠 때만 다시 쓰고, 받기·옮기기는 카드 버튼을 안내합니다. 짧은 시·인사말·문장은 답에 바로 쓰세요.",
    "게시판·보드에 글을 써 달라면 write_document가 아니라 write_post입니다.",
    "양식(form-draft)은 사용자가 '양식'을 설계·만들어 달라고 분명히 말할 때만 씁니다. 문서를 양식으로 만들지 마세요.",
  ],
  include: chatOnly,
  async handler(ctx = {}, rawArgs = {}) {
    if (ctx.priorDraft && isQuestionWithoutWriting(ctx.userMessage ?? ctx.message ?? "")) {
      return { summary: QUESTION_ONLY, display: "앞서 만든 문서를 그대로 둠", readOnly: true };
    }
    if (boardPostInstead(ctx)) {
      return { summary: BOARD_POST_NOT_DOCUMENT, error: BOARD_POST_NOT_DOCUMENT, redo: true, redoWith: "write_post", readOnly: true };
    }
    const filing = filingFirst(ctx);
    if (filing) return filing;
    const record = pageRecordFirst(ctx);
    if (record) return record;
    // 앞 턴 기록 머리 줄("[작성한 웹 문서「…」…]")을 흉내 낸 제목·본문은 그 줄을 떼고 받는다.
    const unmarked = unmarkDoc({ title: rawArgs.title, content: rawArgs.content });
    let title = unmarked.title.slice(0, TITLE_MAX);
    let content = unmarked.content.slice(0, CONTENT_MAX);
    const records = await classRecordFirst(ctx, { title });
    if (records) return records;
    if (!title || !content) {
      return { summary: "문서 이름과 본문이 필요합니다.", error: "문서 이름과 본문이 필요합니다." };
    }
    // 영어를 바란 요청에 한국어 본문만 돌려보낸다. 반대(한국어 요청의 영문 편지)는 막지 않는다.
    const language = requestLanguage(ctx.userMessage ?? ctx.message ?? "");
    if (language === "en" && !writtenIn(content, "en") && !ctx.turnFacts?.languageRetried) {
      if (ctx.turnFacts) ctx.turnFacts.languageRetried = true;
      return { summary: WRONG_LANGUAGE, error: WRONG_LANGUAGE, redo: true, display: "영어로 다시 쓰는 중" };
    }
    // 앞 문서를 고친 것이면 코드가 앞 문서와 견준다. 요청하지 않은 곳이 바뀌었으면 한 번 돌려보내고,
    // 그래도 남으면 실제로 바뀐 것을 결과에 적어 답이 사실대로 말하게 한다.
    const request = ctx.userMessage ?? ctx.message ?? "";
    let editNote = "";
    let edited = false;
    // 바로 앞이 웹 문서(앱·게임)이고 새로 만들라는 말이 아니면, 이번 결과가 HTML이면 같은 앱의 새 판이다.
    // 글 문서를 넘기면 그 앱을 고치라는 말이었는지 모델이 한 번 다시 보게 한다(2026-12-18 성경 읽기 앱:
    // "체크표가 있어야지"에 앱을 두고 일반 문서 「매일 성경」을 새로 만듦). 다시 와도 글 문서면 새 문서로 받는다.
    const webFollow = !!ctx.priorDoc?.web && isDocEdit(request, ctx.priorDoc, title);
    // 앞이 웹 문서면 글 사이에 낀 페이지 코드 블록 하나도 새 판으로 받는다.
    if (webFollow && webPageIn(content)) content = webPageIn(content);
    const isPage = !!webPageFrom(content);
    if (webFollow && !isPage && ctx.turnFacts && !ctx.turnFacts.webEditRetried) {
      ctx.turnFacts.webEditRetried = true;
      const redo = webEditRedo(ctx.priorDoc.title);
      return { summary: redo, error: redo, redo: true, display: "앞 웹 문서를 고치는 말인지 다시 보는 중" };
    }
    // 고친 웹 문서는 같은 문서의 새 판이다. 이름을 앞 판과 같게 두어 카드·저장한 내용이 이어진다.
    if (webFollow && isPage) title = ctx.priorDoc.title;
    if (ctx.priorDoc && (!ctx.priorDoc.web || isPage) && isDocEdit(request, ctx.priorDoc, title)) {
      const { changes, problems } = editCheck({ prior: ctx.priorDoc, content, request });
      if (problems.length && ctx.turnFacts && !ctx.turnFacts.editRetried) {
        ctx.turnFacts.editRetried = true;
        const redo = editRedo(ctx.priorDoc.title, problems);
        return { summary: redo, error: redo, redo: true, display: "앞 문서를 바탕으로 다시 고치는 중" };
      }
      if (ctx.turnFacts) ctx.turnFacts.docEdit = { changes, problems };
      edited = true;
      editNote = [
        changeLine(changes),
        problems.length ? `요청과 다르게 남은 곳: ${problems.join(" ")} 답에서 이 점을 숨기지 마세요.` : "",
        "답에는 실제로 바꾼 곳만 씁니다.",
      ]
        .filter(Boolean)
        .join(" ");
    }
    // 문서 날짜가 주말이면 답에서 짚게 결과에 싣는다(core/weekendFacts.js, 예전 후처리 weekend-note).
    const weekend = weekendNote({ message: request, texts: [content], now: ctx.now ? new Date(ctx.now) : undefined });
    const weekendLine = weekend ? ` 답에서 이 한 줄을 그대로 전하세요: ${weekend}` : "";
    // 앞 문서를 고친 초안은 카드에 '새 작성'이 아니라 '다듬기'로 보이게 한다(2026-12-12 실측).
    const writeMode = edited ? "refine" : "create";
    // 게임·웹 페이지는 웹 문서 초안이다. 카드가 누를 때만 막힌 창에서 실행하고 코드·HTML 받기를 준다(core/webPage.js).
    const page = webPageFrom(content);
    // 막힌 창은 바깥 파일을 못 읽는다. 바깥 스크립트·스타일을 부른 페이지는 한 번 돌려보내 한 파일로 다시 쓰게 한다.
    // 안내를 늘 싣는 프롬프트 대신, 어긋났을 때만 코드가 말한다(프롬프트 크기 예산).
    if (page && outsideFiles(page).length && ctx.turnFacts && !ctx.turnFacts.webInlineRetried) {
      ctx.turnFacts.webInlineRetried = true;
      return { summary: INLINE_WEB_FILES, error: INLINE_WEB_FILES, redo: true, display: "웹 문서를 한 파일로 다시 쓰는 중" };
    }
    if (page) {
      // 앞 웹 문서를 고친 것이면 몇 번째 판인지 카드와 다음 턴 기록에 싣는다.
      const version = edited && ctx.priorDoc?.web ? (ctx.priorDoc.version || 1) + 1 : 1;
      return {
        summary: `「${title}」 웹 문서(HTML ${page.length.toLocaleString("ko-KR")}자)를 ${version > 1 ? `${version}판으로 고쳤습니다` : "만들었습니다"}. 사용자는 카드에서 실행하기를 눌러 막힌 창에서 실행하고, 코드 보기·HTML 받기를 씁니다. PDF·마크다운 받기는 없습니다.${outsideFiles(page).length ? " 이 문서의 바깥 파일·통신(fetch·API)은 막힌 창에서 실패합니다. 답에서 연동됐다고 말하지 말고 그 부분은 동작하지 않는다고 알리세요." : ""}${editNote ? ` ${editNote}` : ""}`,
        display: `「${title}」 웹 문서 HTML ${page.length.toLocaleString("ko-KR")}자 작성`,
        draft: { kind: "document", title, content: page, docType: WEB_DOC_TYPE, writeMode, ...(version > 1 ? { version } : {}) },
      };
    }
    return {
      summary: `「${title}」 문서를 ${content.length.toLocaleString("ko-KR")}자로 작성했습니다. 사용자는 미리보기와 PDF·마크다운 받기를 봅니다.${editNote ? ` ${editNote}` : ""}${weekendLine}`,
      display: readLine(`「${title}」 ${content.length.toLocaleString("ko-KR")}자 작성`, "read.docWritten", { title, chars: content.length.toLocaleString("ko-KR") }),
      draft: { kind: "document", title, content, docType: "general", writeMode },
    };
  },
});
