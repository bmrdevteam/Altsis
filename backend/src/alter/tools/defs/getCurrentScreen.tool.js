/**
 * Chat-only screen summary. The page fields already on the turn are enough.
 * 챗봇을 에이전트로 합치면서(2026-12-10) 화면이 보낸 페이지 데이터(목록·항목)와 함께 보낸 글도 읽는다.
 */

import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { buildAlterChatPageContext, buildAlterChatPageData } from "../../../services/alterCorePrompt.js";
import { screenAppUrls } from "../../core/text.js";
import { screenGroupLines, screenNumbers, screenOf } from "../../core/screenContext.js";

/**
 * 결과 상한(MAX_TOOL_RESULT_CHARS 20000) 안에 들도록 페이지 데이터를 줄인다. 넘으면 레지스트리가 JSON을 잘라 구조가 깨진다.
 * 300줄 문서가 앞만 읽혀 뒤 표의 값을 "문서에 없음"이라 답했다(#1225). 잘리면 그 사실을 요약에 적는다.
 */
const PAGE_DATA_CHARS = 16000;
const CUT_NOTE =
  "화면 데이터가 길어 앞부분만 읽었습니다. 잘린 뒤에 있을 수 있는 값은 '없음'이라고 하지 말고, 보이는 데까지만 확인했다고 밝히세요. 보드 글이면 read_board_posts로 그 글을 다시 읽으세요.";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { screenAdminFormSaved } from "../lib/adminForms.js";
import { say } from "../../core/say.js";

export default defineTool({
  name: "get_current_screen", mcp: "off", studentData: true, needsScreen: true,
  label: "현재 화면",
  description: "이 대화의 현재 화면(유형·라벨·수업)과 화면에 보이는 데이터 목록, 화면이 함께 보낸 글을 읽습니다.",
  input: z.object({}).strict(),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "'이 화면', '여기 있는 목록'처럼 지금 화면을 가리키면 get_current_screen으로 화면 데이터를 읽으세요. 메시지에 붙여 넣은 글은 그 글로 답합니다. 화면 밖 학생·성적·규정은 이 도구로 만들지 마세요.",
  ],
  include: chatOnly,
  async handler(ctx) {
    const screen = ctx?.screen && typeof ctx.screen === "object" ? ctx.screen : {};
    const page = ctx?.pageContext && typeof ctx.pageContext === "object" ? ctx.pageContext : {};
    const summary = buildAlterChatPageContext({ ...screen, sourceText: page.sourceText });
    const data = buildAlterChatPageData(page.chatSnapshot);
    // 숫자 칸의 개수·합·평균·최소·최대는 코드가 센다(계획 5단계). 모델이 표를 다시 읽어 세지 않게 한다.
    const view = screenOf(page);
    const numbers = screenNumbers(view.items).map(
      (n) => `- ${n.field}: 값 있는 항목 ${n.count}개${n.blank ? `(빈 칸 ${n.blank}개 제외)` : ""}, 합 ${n.sum}, 평균 ${n.mean}, 최소 ${n.min}, 최대 ${n.max}`
    );
    const scope = view.partial ? ", 화면에 보이는 항목만" : "";
    const numberBlock = numbers.length ? `\n## 숫자 칸 계산(코드${scope})\n${numbers.join("\n")}` : "";
    // 같은 값이 되풀이되는 칸은 값마다 항목 수·이름을 코드가 센다(결석 학생·학년별 수를 모델이 다시 세다 틀림, 기준선 r10).
    const groups = screenGroupLines(view.items);
    const groupBlock = groups.length ? `\n## 값별 항목 수(코드${scope}, 조건이 겹치면 이 이름들로 세세요)\n${groups.join("\n")}` : "";
    // 화면에 보이는 이 앱의 주소(공개 웹사이트의 공개 URL 등)는 답에 남긴다(#968). 화면 글은
    // pageNote가 아니라 이 도구 결과로 오므로, 여기서 출처 주소로 넘겨야 답을 다듬을 때 지워지지 않는다.
    // 관리자 양식 화면이면 서버에 저장된 시각과 다시 열 주소를 코드가 붙인다(#846). 화면은 저장 안 한 고침 여부만 안다.
    const saved = await screenAdminFormSaved(ctx);
    const savedBlock = saved ? `\n## 서버 저장 상태(코드)\n${saved.line}` : "";
    const screenUrls = screenAppUrls(`${summary}\n${data}`).filter((url) => url.startsWith("https://"));
    return {
      sourceUrls: screenUrls.length ? screenUrls : undefined,
      ...(saved?.links.length ? { links: saved.links } : {}),
      summary: `${summary || "현재 화면 정보가 없습니다."}${numberBlock}${groupBlock}${savedBlock}${data && data.length > PAGE_DATA_CHARS ? `\n${CUT_NOTE}` : ""}`,
      // summary는 모델용 마크다운이라 화면 단계에는 짧은 말을 따로 준다.
      display: summary ? (screen.label || screen.boardName ? readLine(`${String(screen.label || screen.boardName).slice(0, 40)} 읽음`, "read.screen", { name: String(screen.label || screen.boardName).slice(0, 40) }) : "현재 화면 읽음") : say("say.display.noScreen").text,
      pageType: view.kind !== "general" ? view.kind : String(screen.pageType || "general"),
      pageData: data ? data.slice(0, PAGE_DATA_CHARS) : undefined,
      pageDataTruncated: data && data.length > PAGE_DATA_CHARS ? true : undefined,
    };
  },
});
