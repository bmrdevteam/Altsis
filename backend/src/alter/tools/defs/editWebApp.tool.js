/**
 * 이 대화의 웹 앱 고치기. 고칠 앱은 서버가 대화에 저장된 마지막 웹 앱 초안에서 읽고(core/webApp.js priorWebAppOf),
 * 바꿀 곳(찾을 글 → 바꿀 글)만 받아 서버가 적용한다. 제목은 그대로, 판은 하나 올린다.
 *
 * 2026-12-19 성경 읽기 앱: "66권 체크표도 있어야해"에 앱을 두고 일반 문서가 새로 생겼다. 그때는 모델이 HTML 전체를
 * 다시 써서 문서 도구에 넘겨야 했고, 앞 앱은 화면이 보낸 기록 줄로 짐작했다. 이제 앱 고치기는 이 도구 하나다.
 * 고친 HTML 전체는 받지 않는다: 첫 측정(17문제)에서 전체를 다시 쓰다 응답 한도(8,192토큰)에 두 번 끊겨 아무것도 못 냈다.
 */
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { outsideFiles, webPageFrom } from "../../core/webPage.js";
import { editMissText, editPass } from "../../core/editPass.js";
import { priorWebAppOf } from "../../core/webApp.js";
import { INLINE_WEB_FILES, trialMiss, unknownLibNote, webAppResult } from "./makeWebApp.tool.js";
import { adoptCdnLibs, unknownWebLibs } from "../../core/webLibs.js";

const NO_APP =
  "이 대화에는 고칠 웹 앱이 없습니다. 새 앱이면 make_web_app으로 만드세요. 사용자가 말한 앱이 다른 대화에 있으면 그렇다고 답하세요.";
const NO_EDITS = "바꿀 곳(edits)이 필요합니다. 지금 HTML(턴 자료)에서 찾을 글을 글자 그대로 옮겨 넘기세요.";
const NOT_A_PAGE = "바꾼 결과가 HTML 페이지가 아닙니다(문서 틀이나 스크립트가 지워짐). 지운 곳을 되살리는 바꿀 곳으로 다시 넘기세요.";

export default defineTool({
  name: "edit_web_app", mcp: "off",
  label: "웹 앱 고치기",
  description:
    "이 대화에 있는 웹 앱을 고칩니다. 바꿀 곳만 찾아 바꾸기로 넘기면 서버가 지금 HTML에 적용해 같은 앱의 다음 판 카드를 냅니다. 저장하지 않습니다.",
  makes: "이 대화의 웹 앱 다음 판",
  input: z
    .object({
      edits: z
        .array(z.object({ find: z.string().min(1), replace: z.string() }).strict())
        .min(1)
        .max(60),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: [
    "이 대화의 웹 앱을 고치라면 edit_web_app에 바꿀 곳만 넘깁니다(HTML 전체를 다시 쓰지 않음). find는 턴 자료의 HTML에서 글자 그대로, 한 곳만 가리키게 옮깁니다. 새 기능은 넣을 자리의 줄을 find로 잡아 replace에 그 줄과 새 코드를 씁니다.",
  ],
  // 이 대화에 웹 앱이 있을 때만 싣는다(runAlterAgent deps.webAppOpen, 서버가 대화에서 읽은 앱).
  include: (deps = {}) => chatOnly(deps) && deps.webAppOpen === true,
  async handler(ctx = {}, rawArgs = {}) {
    const app = priorWebAppOf(ctx);
    if (!app) return { summary: NO_APP, error: NO_APP };
    const edits = Array.isArray(rawArgs.edits) ? rawArgs.edits : [];
    if (!edits.length) return { summary: NO_EDITS, error: NO_EDITS, redo: true, display: "바꿀 곳을 다시 찾는 중" };
    const facts = ctx.turnFacts || {};
    const passed = editPass(facts.webHtmlNow || app.html, edits, facts.webEditsDone);
    if (passed.problems.length) {
      Object.assign(facts, { webHtmlNow: passed.text, webEditsDone: passed.done });
      const why = editMissText(passed.problems, edits.length, "HTML");
      return { summary: why, error: why, redo: true, display: "바꿀 곳을 다시 찾는 중" };
    }
    Object.assign(facts, { webHtmlNow: "", webEditsDone: [] });
    const { html, adopted } = adoptCdnLibs(passed.text);
    if (!webPageFrom(html)) return { summary: NOT_A_PAGE, error: NOT_A_PAGE, redo: true, display: "고친 HTML을 다시 보는 중" };
    const unknown = unknownWebLibs(html);
    if (unknown.length && ctx.turnFacts && !ctx.turnFacts.webLibRetried) {
      ctx.turnFacts.webLibRetried = true;
      const note = unknownLibNote(unknown);
      return { summary: note, error: note, redo: true, display: "웹 앱 라이브러리를 다시 고르는 중" };
    }
    if (outsideFiles(html).length > outsideFiles(app.html).length && ctx.turnFacts && !ctx.turnFacts.webInlineRetried) {
      ctx.turnFacts.webInlineRetried = true;
      return { summary: INLINE_WEB_FILES, error: INLINE_WEB_FILES, redo: true, display: "웹 앱을 한 파일로 다시 쓰는 중" };
    }
    // 카드를 낸 뒤 같은 턴에 더 고치면 방금 고친 본문에 이어서 넣는다. 원래 앱에 다시 넣으면 앞서 고친 것이 빠지고 찾는 글도 어긋난다(2026-12-27 tc-new-web-quiz).
    Object.assign(facts, { webHtmlNow: html, webEditsDone: passed.done });
    const stuck = await trialMiss(html, ctx.turnFacts);
    if (stuck) return stuck;
    return webAppResult({ title: app.title, html, version: app.version + 1, writeMode: "refine", verb: `${app.version + 1}판으로 고쳤습니다`, adopted });
  },
});
