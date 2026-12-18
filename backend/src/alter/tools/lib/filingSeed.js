/**
 * 화면 밖에서 신청서·기안을 써 달라는 말에 낼 양식을 턴 앞에 코드가 찾아 둔다(agent/preload.js seed).
 *
 * 비용 줄이기 기준선(2026-12-18, 61문제): 「현장체험학습 신청서 좀 써 줘」에 모델이 문서부터 길게 써서
 * filingGuard가 돌려보내고, find_my_form을 부른 뒤 문서를 다시 써 8.97 Alt(상한 5)가 들었다. 맞게 가도
 * find_my_form → 답으로 모델 호출이 두 번이다. 찾기는 모델이 고를 일이 아니라 늘 하는 첫 단계라 코드가 먼저 한다:
 * find_my_form과 같은 판정(handler)을 이번 말로 불러 결과는 턴 사실(formResult)에 두고, 바로가기는 seed로 붙인다.
 * 그러면 모델은 첫 호출에 답하고, find_my_form을 다시 불러도 같은 결과를 받으며, 문서 쓰기는 돌려보내지 않는다(formLookedUp).
 */
import { carryAsk } from "../../../services/alterGuideLinks.js";
import { stated } from "../../core/counts.js";
import { writesFiling } from "../../routing/rules/intent.js";

const QUERY_MAX = 120;

/** 응답 초안이 화면에서 바로 일하는 자리(응답 작성 화면·활동 편집 화면)면 찾지 않는다(formResponseDraftTarget). */
const onFilingScreen = (page = {}) => page.pageType === "form-response" || (page.pageType === "activity" && Boolean(page.formId || page.activityEditor));

/**
 * @param {{ ctx: object, message: string, tools: object[] }} args ctx는 도구 문맥(turnFacts 포함)
 * @returns {Promise<{ links: object[], mustSay: object[], note: string } | null>}
 */
export const loadFilingSeed = async ({ ctx, message, tools } = {}) => {
  const text = String(message || "");
  const finder = (Array.isArray(tools) ? tools : []).find((tool) => tool?.name === "find_my_form" && typeof tool.execute === "function");
  if (!finder || !ctx?.turnFacts || !writesFiling(text) || onFilingScreen(ctx.pageContext || {})) return null;
  // 턴 도구(registry toRuntimeTool)는 execute(ctx, args)로 부른다. handler를 찾았더니 늘 없어서 seed가 한 번도 안 붙었다(12-18 재측정).
  const result = await finder.execute({ ...ctx, userMessage: text }, { query: text.slice(0, QUERY_MAX) });
  if (!result || result.error) return null;
  const forms = (Array.isArray(result.forms) ? result.forms : []).map((row) => row.form).filter(Boolean);
  const links = (Array.isArray(result.links) ? result.links : []).map((link) => carryAsk(link, text));
  const note = [
    `[낼 양식(코드가 턴 앞에 find_my_form으로 찾음)] ${result.summary}`,
    links.length ? "바로가기는 화면이 답 아래 붙입니다." : "",
    "find_my_form을 다시 부르지 말고 이것으로 바로 답하세요. 맞는 양식이 있으면 문서(write_document)를 쓰지 않습니다.",
  ].filter(Boolean).join(" ");
  return { links, mustSay: forms.length ? [stated("낼 양식", forms.map((name) => `「${name}」`).join(", "))] : [], note };
};
