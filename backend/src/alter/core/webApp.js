/**
 * 이 대화의 웹 앱(실행하는 HTML 페이지 초안). 종류와 판은 서버가 정한다.
 *
 * 왜: 2026-12-19 시험 서버 측정(턴 살핌, core/turnProbe.js)에서 "성경읽기앱 만들어줘" 세 번 중 두 번이 HTML이 아닌
 * 글 문서가 됐다. 그때는 문서 도구 하나(write_document)가 모델이 쓴 본문 모양을 보고 웹 문서인지 짐작했고,
 * 후속 요청("66권 체크표도 있어야해")은 화면이 보낸 기록 줄을 정규식으로 읽어 앞 앱을 찾았다.
 * 이제는
 *  - 앱을 만드는 도구(make_web_app)와 고치는 도구(edit_web_app)가 따로 있고, 도구가 종류를 정한다.
 *  - 고칠 앱은 서버가 대화에 저장된 마지막 웹 문서 초안에서 읽는다(services/alterCarriedAttachments.js carriedWebApp).
 *  - 고치기는 바꿀 곳만 받아(찾아 바꾸기) 서버가 저장된 HTML에 적용하고, 제목은 그대로·판은 하나 올린다.
 *    HTML 전체를 다시 쓰지 않으니 응답 한도(8,192토큰)에 걸리지 않고 바꾸지 않은 코드가 그대로 남는다.
 */
import { WEB_DOC_TYPE } from "./webPage.js";

/** 턴 자료에 싣는 앱 HTML의 길이 한도. 넘으면 앞부분만 싣고 그렇다고 적는다. */
export const WEB_APP_DATA_CHARS = 60000;

/** 저장된 초안(또는 측정이 넘긴 초안)을 { title, html, version }으로. 웹 문서가 아니면 null. */
export const webAppFromDraft = (draft) => {
  if (!draft || typeof draft !== "object" || draft.kind !== "document" || draft.docType !== WEB_DOC_TYPE) return null;
  const html = String(draft.content || "");
  if (!html.trim()) return null;
  const version = Math.max(1, Math.floor(Number(draft.version) || 1));
  return { title: String(draft.title || "").trim() || "웹 앱", html, version };
};

/** 이번 턴에 서버가 실어 준 이 대화의 웹 앱(routes/alterTurnHandler → context.priorWebApp). 없으면 null. */
export const priorWebAppOf = (ctx) => {
  const app = ctx?.pageContext?.priorWebApp;
  if (!app || typeof app !== "object") return null;
  const html = String(app.html || "");
  if (!html.trim()) return null;
  return { title: String(app.title || "").trim() || "웹 앱", html, version: Math.max(1, Math.floor(Number(app.version) || 1)) };
};

const countOf = (text, part) => {
  let count = 0;
  for (let at = text.indexOf(part); at !== -1; at = text.indexOf(part, at + part.length)) count += 1;
  return count;
};

/** 빈칸·줄바꿈 수만 다른 한 곳. 모델은 들여쓰기를 자주 다르게 옮긴다. 한 곳이 아니면 null. */
const looseSpot = (text, find) => {
  const words = find.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;
  const spots = [...text.matchAll(new RegExp(words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"), "g"))];
  return spots.length === 1 ? { at: spots[0].index, size: spots[0][0].length } : null;
};

/**
 * 한 곳을 바꾼다. 줄을 통째로 뺐으면 그 줄의 줄바꿈도 뺀다: 표에서 한 줄을 빼자 빈 줄이 남아 표가 둘로 끊기고 아래쪽이 글자로
 * 풀려 나왔다(2026-12-31 drA1·drA2, 여섯 번 모두).
 */
const putAt = (text, at, size, put) => {
  const [before, after] = [text.slice(0, at), text.slice(at + size)];
  const lineGone = !put && size > 0 && (!before || before.endsWith("\n")) && after.startsWith("\n");
  return `${before}${put}${lineGone ? after.slice(1) : after}`;
};

/**
 * 찾아 바꾸기 묶음을 차례로 적용한다. 찾는 글이 없거나(빈칸 수만 다르면 찾은 것으로 본다) 두 곳 이상이면 그 묶음은 적용하지 않고 problems에 적는다.
 * @param {string} html
 * @param {Array<{ find: string, replace: string }>} edits
 * @returns {{ html: string, applied: number, problems: Array<{ index: number, kind: "missing"|"ambiguous", count: number }> }}
 */
export const applyEdits = (html, edits) => {
  let out = String(html || "");
  const problems = [];
  let applied = 0;
  (Array.isArray(edits) ? edits : []).forEach((edit, index) => {
    const find = String(edit?.find ?? "");
    const count = find ? countOf(out, find) : 0;
    const loose = find && count === 0 ? looseSpot(out, find) : null;
    if (loose) {
      // 앞뒤 빈칸은 본문의 것을 남기므로, 바꿀 글에서 같은 자리의 빈칸은 뺀다.
      let put = String(edit?.replace ?? "");
      if (find !== find.trimStart()) put = put.trimStart();
      if (find !== find.trimEnd()) put = put.trimEnd();
      out = putAt(out, loose.at, loose.size, put);
      applied += 1;
      return;
    }
    if (count !== 1) {
      problems.push({ index, kind: count === 0 ? "missing" : "ambiguous", count });
      return;
    }
    out = putAt(out, out.indexOf(find), find.length, String(edit?.replace ?? ""));
    applied += 1;
  });
  return { html: out, applied, problems };
};

/** 적용하지 못한 묶음을 모델에게 알리는 말. */
export const editProblemsText = (problems, where = "HTML") =>
  problems
    .map((p) => `${p.index + 1}번째 묶음${p.find ? `(${p.find.trim().split("\n")[0].slice(0, 40)})` : ""}: ${p.kind === "missing" ? `찾는 글이 지금 ${where}에 없음` : `찾는 글이 ${p.count}곳에 있어 어디를 바꿀지 모름(앞뒤 줄을 더 넣어 한 곳만 가리키게)`}`)
    .join("\n");

/**
 * 앱이 있는 대화의 턴 안내. 「오늘 읽을 분량도 보여 줘」를 앱에 넣지 않고 「어떤 방식으로 보여 드릴까요?」만 묻거나,
 * 제품 안내를 뒤져 그런 기능이 없다고 답했다(2026-12-29 rg-webapp-today, 옛 코드 9번 중 2번·새 코드 18번 중 6번).
 */
export const WEB_APP_NOW =
  "이 대화에서 만든 웹 앱이 있습니다. 「○○도 보여 줘」·「○○이 있어야 해」는 앱에 그 기능을 넣으라는 말입니다. 앱에 아직 없으면 제품 안내나 자료를 찾거나 답 글로 대신 알려 주지 말고 edit_web_app으로 이번 턴에 바로 넣으세요. 방식이 갈리면 가장 흔한 것으로 정해 앱 안에서 바꿀 수 있게 하고, 어떻게 정했는지 한 문장으로 알리세요. 앱과 상관없는 말이면 이 안내를 따르지 않습니다.";

/**
 * 턴 자료(남이 쓴 글처럼 데이터로 싣는 칸, agent/turnData.js)에 넣을 앱 설명과 지금 HTML.
 * 고치기 도구의 찾는 글은 이 HTML에서 그대로 옮겨야 한다.
 */
export const webAppTurnData = (app) => {
  if (!app) return "";
  const cut = app.html.length > WEB_APP_DATA_CHARS;
  const html = cut ? app.html.slice(0, WEB_APP_DATA_CHARS) : app.html;
  return [
    `[이 대화의 웹 앱] 「${app.title}」 ${app.version}판, HTML ${app.html.length.toLocaleString("ko-KR")}자. 사용자 화면에 실행 카드로 있습니다.`,
    "이 앱의 기능·화면·데이터를 바꾸라는 말이면 edit_web_app에 바꿀 곳(찾을 글과 바꿀 글)만 넘기세요. 찾을 글은 아래 HTML에서 글자 그대로 옮깁니다. 새 앱을 따로 만들라는 말일 때만 make_web_app입니다.",
    cut ? `(HTML이 길어 앞 ${WEB_APP_DATA_CHARS.toLocaleString("ko-KR")}자만 싣습니다. 실린 부분에서만 찾을 글을 고르세요.)` : "",
    "```html",
    html,
    "```",
  ]
    .filter(Boolean)
    .join("\n");
};
