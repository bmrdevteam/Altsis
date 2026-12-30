/**
 * 웹 앱 만들기(실행하는 HTML 페이지·게임·도구). 도구가 종류를 정한다: 이 도구로 만든 초안은 늘 웹 문서다.
 *
 * 2026-12-19 시험 서버 측정에서 "성경읽기앱 만들어줘" 세 번 중 두 번이 문서 도구(write_document)로 글 문서가 됐다.
 * 그때는 문서 도구 하나가 본문 모양으로 웹 문서인지 짐작했다. 앱은 이 도구, 글은 문서 도구로 나눈다(core/webApp.js).
 * 저장하지 않으므로 확인 카드가 없다. 화면은 실행 카드(누를 때만 막힌 창에서 실행)를 낸다.
 */
import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { appTrial } from "../lib/appTrial.js";
import { chatOnly } from "../lib/chatOnly.js";
import { WEB_DOC_TYPE, outsideFiles, webPageFrom } from "../../core/webPage.js";
import { priorWebAppOf } from "../../core/webApp.js";
import { quoteWith } from "../../core/particle.js";
import { siteNotApp } from "../../skills/sourceDrafts.js";
import { WEB_LIBS, adoptCdnLibs, unknownWebLibs, webLibGuide } from "../../core/webLibs.js";

const TITLE_MAX = 120;
export const WEB_APP_MAX = 60000;

const NOT_A_PAGE =
  "html에 실행할 HTML 페이지 한 파일 전체(<!DOCTYPE html>부터, CSS·JS를 안에 넣어)를 넘기세요. 설명 글·마크다운은 받지 않습니다. 사용자가 앱이 아니라 글 문서를 원하면 write_document입니다.";
// 웹 앱은 막힌 창(인터넷·바깥 파일 없음)에서 돈다(frontend alterUi/webDoc.ts의 CSP).
export const INLINE_WEB_FILES = `웹 앱은 인터넷과 바깥 파일을 쓸 수 없는 막힌 창에서 실행됩니다. 바깥 주소의 스크립트·스타일·글꼴을 부르지 말고, fetch·API 연동처럼 바깥과 주고받는 코드도 쓰지 마세요(늘 실패합니다). CSS·JS·데이터를 모두 HTML 한 파일 안에 넣어 다시 부르세요. ${webLibGuide()} 데이터가 너무 커서 담을 수 없으면 그 사실을 사용자에게 그대로 말하세요.`;
/** 목록에 없는 Altsis 라이브러리를 부르면 한 번 다시 쓰게 한다. */
export const unknownLibNote = (names) => `Altsis 라이브러리 ${names.map((name) => `「${name}」`).join("·")}는 없습니다. ${webLibGuide()} 목록에 없는 것은 HTML 안에 직접 쓰세요.`;
const priorAppNote = (app) =>
  `이 대화에 이미 웹 앱${quoteWith(app.title, "이/가")} 있습니다(${app.version}판). 그 앱을 고치라는 말이면 edit_web_app에 바꿀 곳만 넘기세요. 사용자가 새 앱을 따로 만들라고 했으면 같은 인자로 make_web_app을 다시 부르세요.`;

/** 한 번 열어 보고 멈추면 그 까닭을 한 번만 돌려준다. 가짜 화면이 틀렸을 수도 있어 두 번 막지 않는다. 바깥 라이브러리를 부르는 앱은 그 이름을 몰라 판단하지 않는다. */
export const trialMiss = async (html, facts) => {
  if (!facts || facts.webTrialAsked || outsideFiles(html).length) return null;
  const why = await appTrial(html);
  if (!why) return null;
  facts.webTrialAsked = true;
  const note = `앱을 열어 보니 돌지 않습니다. ${why}\n값을 다 만든 뒤에 그리는지, 이름이 쓰기 전에 만들어지는지 보고 고쳐 다시 넘기세요. 아직 카드를 내지 않았습니다.`;
  return { summary: note, error: note, redo: true, display: "웹 앱을 열어 보고 고치는 중" };
};

/** 웹 앱 초안과 결과 요약. 고치기 도구도 같은 꼴로 돌려준다. */
export const webAppResult = ({ title, html, version, writeMode, verb, adopted = [] }) => ({
  summary: `「${title}」 웹 앱(HTML ${html.length.toLocaleString("ko-KR")}자)을 ${verb}. 사용자는 카드에서 실행하기를 눌러 막힌 창에서 실행하고, 코드 보기·HTML 받기를 씁니다. PDF·마크다운 받기는 없습니다.${adopted.length ? ` 바깥 CDN 주소를 Altsis 라이브러리 태그(${adopted.map((name) => WEB_LIBS[name].tag).join(" ")})로 바꿨습니다. 다음에도 이 태그를 쓰세요.` : ""}${outsideFiles(html).length ? " 이 앱의 바깥 파일·통신(fetch·API)은 막힌 창에서 실패합니다. 답에서 연동됐다고 말하지 말고 그 부분은 동작하지 않는다고 알리세요." : ""}`,
  display: readLine(`「${title}」 웹 앱 ${version > 1 ? `${version}판 ` : ""}HTML ${html.length.toLocaleString("ko-KR")}자`, version > 1 ? "read.webAppVersion" : "read.webApp", { title, chars: html.length.toLocaleString("ko-KR"), ...(version > 1 ? { version } : {}) }),
  draft: { kind: "document", title, content: html, docType: WEB_DOC_TYPE, writeMode, ...(version > 1 ? { version } : {}) },
});

export default defineTool({
  name: "make_web_app", mcp: "off",
  label: "웹 앱 만들기",
  description:
    "눌러서 쓰는 앱·게임·도구를 HTML 한 파일로 만들어 실행 카드로 보여 줍니다. 저장하지 않습니다.",
  makes: "웹 앱·게임·도구(HTML 한 파일)",
  input: z
    .object({
      title: z.string().min(1).max(TITLE_MAX * 4),
      html: z.string().min(1).max(WEB_APP_MAX),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: [
    "앱·게임은 make_web_app에 HTML 한 파일 전체(바깥 파일·인터넷 없이)를 넘깁니다. 라이브러리: <link data-alter-lib=\"app\">(.card .btn, 다크 자동), <script data-alter-lib=\"chart\"></script>(katex·chart·three·matter·confetti).",
  ],
  include: chatOnly,
  async handler(ctx = {}, rawArgs = {}) {
    const title = String(rawArgs.title || "").trim().slice(0, TITLE_MAX);
    // 흔한 CDN 주소(Chart.js·three.js 등)는 다시 쓰게 하지 않고 같은 Altsis 라이브러리로 바꾼다.
    const { html, adopted } = adoptCdnLibs(webPageFrom(rawArgs.html) || "");
    if (!title) return { summary: "앱 이름(title)이 필요합니다.", error: "앱 이름(title)이 필요합니다." };
    if (!html) return { summary: NOT_A_PAGE, error: NOT_A_PAGE, redo: true, display: "HTML 한 파일로 다시 쓰는 중" };
    const site = ctx.skillGate && ctx.turnFacts && !ctx.turnFacts.siteNotAppAsked ? siteNotApp(ctx.userMessage) : "";
    if (site) {
      ctx.turnFacts.siteNotAppAsked = true;
      return { summary: site, error: site, redo: true, redoWith: "use_skill", display: "홈페이지로 만들지 다시 보는 중" };
    }
    // 이 대화에 앱이 있는데 새로 만들면 한 번 묻는다. 같은 인자로 다시 오면 새 앱으로 받는다.
    const prior = priorWebAppOf(ctx);
    if (prior && ctx.turnFacts && !ctx.turnFacts.webAppNewAsked) {
      ctx.turnFacts.webAppNewAsked = true;
      const note = priorAppNote(prior);
      return { summary: note, error: note, redo: true, display: "앞 앱을 고치는 말인지 다시 보는 중" };
    }
    const unknown = unknownWebLibs(html);
    if (unknown.length && ctx.turnFacts && !ctx.turnFacts.webLibRetried) {
      ctx.turnFacts.webLibRetried = true;
      const note = unknownLibNote(unknown);
      return { summary: note, error: note, redo: true, display: "웹 앱 라이브러리를 다시 고르는 중" };
    }
    if (outsideFiles(html).length && ctx.turnFacts && !ctx.turnFacts.webInlineRetried) {
      ctx.turnFacts.webInlineRetried = true;
      return { summary: INLINE_WEB_FILES, error: INLINE_WEB_FILES, redo: true, display: "웹 앱을 한 파일로 다시 쓰는 중" };
    }
    const stuck = await trialMiss(html, ctx.turnFacts);
    if (stuck) return stuck;
    return webAppResult({ title, html, version: 1, writeMode: "create", verb: "만들었습니다", adopted });
  },
});
