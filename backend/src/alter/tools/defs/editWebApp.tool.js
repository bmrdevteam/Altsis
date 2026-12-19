/**
 * 이 대화의 웹 앱 고치기. 고칠 앱은 서버가 대화에 저장된 마지막 웹 앱 초안에서 읽고(core/webApp.js priorWebAppOf),
 * 바꿀 곳(찾을 글 → 바꿀 글)만 받아 서버가 적용한다. 제목은 그대로, 판은 하나 올린다.
 *
 * 2026-12-19 성경 읽기 앱: "66권 체크표도 있어야해"에 앱을 두고 일반 문서가 새로 생겼다. 그때는 모델이 HTML 전체를
 * 다시 써서 문서 도구에 넘겨야 했고, 앞 앱은 화면이 보낸 기록 줄로 짐작했다. 이제 앱 고치기는 이 도구 하나다.
 */
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { outsideFiles, webPageFrom } from "../../core/webPage.js";
import { applyEdits, editProblemsText, priorWebAppOf } from "../../core/webApp.js";
import { INLINE_WEB_FILES, WEB_APP_MAX, webAppResult } from "./makeWebApp.tool.js";

const NO_APP =
  "이 대화에는 고칠 웹 앱이 없습니다. 새 앱이면 make_web_app으로 만드세요. 사용자가 말한 앱이 다른 대화에 있으면 그렇다고 답하세요.";
const NOTHING =
  "바꿀 곳이 없습니다. edits에 찾을 글(find, 지금 HTML에서 글자 그대로)과 바꿀 글(replace)을 넘기거나, 크게 바꿀 때는 html에 고친 전체를 넘기세요.";
const NOT_A_PAGE = "html에는 고친 HTML 페이지 한 파일 전체를 넘기세요.";

export default defineTool({
  name: "edit_web_app", mcp: "off",
  label: "웹 앱 고치기",
  description:
    "이 대화에 있는 웹 앱의 기능·화면·데이터를 고칩니다. 바꿀 곳만 찾아 바꾸기로 넘기면 서버가 지금 HTML에 적용해 같은 앱의 다음 판 실행 카드를 냅니다. 저장하지 않습니다.",
  makes: "이 대화의 웹 앱 다음 판",
  input: z
    .object({
      edits: z
        .array(z.object({ find: z.string().min(1), replace: z.string() }).strict())
        .max(60)
        .optional(),
      html: z.string().min(1).max(WEB_APP_MAX).optional(),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: [
    "이 대화의 웹 앱에 기능·화면·데이터를 더하거나 고치라면 edit_web_app입니다. edits의 find는 턴 자료의 지금 HTML에서 글자 그대로 옮기고 한 곳만 가리키게 앞뒤 줄을 넣습니다. 큰 데이터(목록 등)는 넣을 자리의 줄을 find로 잡아 replace에 그 줄과 데이터를 함께 씁니다.",
  ],
  // 이 대화에 웹 앱이 있을 때만 싣는다(runAlterAgent deps.webAppOpen, 서버가 대화에서 읽은 앱).
  include: (deps = {}) => chatOnly(deps) && deps.webAppOpen === true,
  async handler(ctx = {}, rawArgs = {}) {
    const app = priorWebAppOf(ctx);
    if (!app) return { summary: NO_APP, error: NO_APP };
    const edits = Array.isArray(rawArgs.edits) ? rawArgs.edits : [];
    let html = "";
    if (rawArgs.html) {
      html = webPageFrom(rawArgs.html) || "";
      if (!html) return { summary: NOT_A_PAGE, error: NOT_A_PAGE, redo: true, display: "고친 HTML 전체로 다시 쓰는 중" };
    } else if (edits.length) {
      const applied = applyEdits(app.html, edits);
      if (applied.problems.length) {
        const why = `바꿀 곳 ${edits.length}묶음 가운데 ${applied.problems.length}묶음을 적용하지 못했습니다. 아무것도 바꾸지 않았습니다.\n${editProblemsText(applied.problems)}\n지금 HTML(턴 자료)에서 찾을 글을 글자 그대로 다시 옮겨 edits 전체를 다시 넘기세요.`;
        return { summary: why, error: why, redo: true, display: "바꿀 곳을 다시 찾는 중" };
      }
      html = applied.html;
      if (!webPageFrom(html)) return { summary: NOT_A_PAGE, error: NOT_A_PAGE, redo: true, display: "고친 HTML을 다시 보는 중" };
    } else {
      return { summary: NOTHING, error: NOTHING, redo: true };
    }
    if (outsideFiles(html).length > outsideFiles(app.html).length && ctx.turnFacts && !ctx.turnFacts.webInlineRetried) {
      ctx.turnFacts.webInlineRetried = true;
      return { summary: INLINE_WEB_FILES, error: INLINE_WEB_FILES, redo: true, display: "웹 앱을 한 파일로 다시 쓰는 중" };
    }
    return webAppResult({ title: app.title, html, version: app.version + 1, writeMode: "refine", verb: `${app.version + 1}판으로 고쳤습니다` });
  },
});
