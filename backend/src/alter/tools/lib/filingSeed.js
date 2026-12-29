/**
 * 신청서·기안을 써 달라는 말에 낼 양식을 턴 앞에 코드가 찾아 둔다(agent/preload.js seed).
 *
 * 비용 줄이기 기준선(2026-12-18, 61문제): 「현장체험학습 신청서 좀 써 줘」에 모델이 문서부터 길게 써서
 * filingGuard가 돌려보내고, find_my_form을 부른 뒤 문서를 다시 써 8.97 Alt(상한 5)가 들었다. 맞게 가도
 * find_my_form → 답으로 모델 호출이 두 번이다. 찾기는 모델이 고를 일이 아니라 늘 하는 첫 단계라 코드가 먼저 한다:
 * find_my_form과 같은 판정(handler)을 이번 말로 불러 결과는 턴 사실(formResult)에 두고, 바로가기는 seed로 붙인다.
 * 그러면 모델은 첫 호출에 답하고, find_my_form을 다시 불러도 같은 결과를 받으며, 문서 쓰기는 돌려보내지 않는다(formLookedUp).
 *
 * 찾은 것이(또는 지금 연 활동이) 기안문·결재 양식이면 채울 자리·결재선·작성 규칙까지 읽어 둔다. 모델은 첫 호출에
 * submit_form_response로 값을 넣어 확인 카드를 낸다(2026-12-26 forms 측정: 양식을 앞에 두고도 이름으로 찾다가 못 찾음).
 */
import { carryAsk } from "../../../services/alterGuideLinks.js";
import { stated } from "../../core/counts.js";
import { openCardTools } from "../../core/openCard.js";
import { dataBlock } from "../../core/untrusted.js";
import { asksOnly, writesFiling } from "../../routing/rules/intent.js";
import { writesOfficial } from "../../routing/rules/officialAsk.js";
import { isFormalForm } from "./formalResponse.js";
import { formalSheet, lineTalk, signerAsk } from "./formalSheet.js";
import { officialDoc } from "./officialDoc.js";
import { saidDatesNote } from "./saidDates.js";
import { NO_FORM, isWeekdayForm, pickRespondForm, priorResponse } from "./respondTarget.js";

const QUERY_MAX = 120;
const SHEET_MAX = 9000;

/** 응답 초안이 화면에서 바로 일하는 자리(응답 작성 화면·활동 편집 화면)면 찾지 않는다(formResponseDraftTarget). */
const onFilingScreen = (page = {}) => page.pageType === "form-response" || (page.pageType === "activity" && Boolean(page.formId || page.activityEditor));

/** 바로 앞 요청이 기안이고 이번 말이 그것을 고치는 말인가(「물감은 18세트로 줄여 줘」). 그 카드가 남아 있으면(onCard) 몇 턴 앞이든 찾는다. 돌려주는 값은 앞 기안 요청. */
const goingOn = (text, history, onCard) => {
  if (asksOnly(text)) return "";
  const said = (Array.isArray(history) ? history : []).filter((row) => row?.role === "user").map((row) => String(row.content || "")).filter((one) => one.trim() !== text.trim());
  return (onCard ? said : said.slice(-2)).reverse().find(writesFiling) || "";
};

/** 그 활동이 지금 채워 낼 수 있는 기안 양식이면 자리와 결재선. 아니면 null. */
const formalSeed = async (ctx, activity, again) => {
  const { hit } = await pickRespondForm(ctx, activity);
  if (!hit?.check.allowed || !isFormalForm(hit.form) || isWeekdayForm(hit.form)) return null;
  if ((await priorResponse(ctx, hit.form)).kind === "done") return null;
  const sheet = await formalSheet(ctx, hit);
  ctx.turnFacts.filingForm = String(hit.form._id);
  ctx.turnFacts.formLookedUp = true;
  return {
    links: [],
    mustSay: [],
    note: [
      `[낼 양식(코드가 턴 앞에 읽음)] 자료 filing_form 칸의 양식에 냅니다. 양식 찾기·활동 읽기·템플릿 없이 submit_form_response를 activity 없이 바로 부르세요: 문서 자리마다 값, 결재자, 회람을 한 번에.`,
      `글은 그 칸의 작성 규칙과 서식을 따르세요. 확인 카드가 저장 전 확인이라 올릴지·이 양식이 맞는지 따로 묻지 않습니다. ${signerAsk(lineTalk(ctx))}`,
      saidDatesNote(ctx.userMessage ?? ctx.message),
      again ? "앞에서 낸 기안을 고치는 요청이면 바뀐 것만 고치고 나머지 값·결재자·회람은 앞과 같게 모두 다시 넣으세요." : "",
    ].filter(Boolean).join(" "),
    data: dataBlock("filing_form", `「${hit.board.name}」 보드의 활동 「${hit.form.title}」\n${sheet}`, { notice: "", maxChars: SHEET_MAX }),
  };
};

/**
 * @param {{ ctx: object, message: string, history?: object[], tools: object[] }} args ctx는 도구 문맥(turnFacts 포함)
 * @returns {Promise<{ links: object[], mustSay: object[], note: string, data?: string } | null>}
 */
export const loadFilingSeed = async ({ ctx, message, history, tools } = {}) => {
  const text = String(message || "");
  const has = (name) => (Array.isArray(tools) ? tools : []).find((tool) => tool?.name === name && typeof tool.execute === "function");
  if (!ctx?.turnFacts) return null;
  const page = ctx.pageContext || {};
  const before = writesFiling(text) ? "" : goingOn(text, history, openCardTools(ctx).includes("submit_form_response"));
  if (!before && !writesFiling(text)) return writesOfficial(text) && has("write_document") ? { links: [], mustSay: [], ...(await officialDoc({ ...ctx, userMessage: text })) } : null;
  const fills = Boolean(has("submit_form_response"));
  if (onFilingScreen(page)) return fills && page.pageType === "activity" && page.formId ? formalSeed(ctx, String(page.formId), before) : null;
  const finder = has("find_my_form");
  if (!finder) return null;
  const asked = before || text;
  // 턴 도구(registry toRuntimeTool)는 execute(ctx, args)로 부른다. handler를 찾았더니 늘 없어서 seed가 한 번도 안 붙었다(12-18 재측정).
  const result = await finder.execute({ ...ctx, userMessage: asked }, { query: asked.slice(0, QUERY_MAX) });
  if (!result || result.error) return null;
  const rows = Array.isArray(result.forms) ? result.forms : [];
  const filled = fills && rows.length === 1 && rows[0].id ? await formalSeed(ctx, rows[0].id, before).catch(() => null) : null;
  if (filled) return filled;
  if (before) return null;
  const forms = rows.map((row) => row.form).filter(Boolean);
  const links = (Array.isArray(result.links) ? result.links : []).map((link) => carryAsk(link, text));
  const note = [
    `[낼 양식(코드가 턴 앞에 find_my_form으로 찾음)] ${result.summary}`,
    links.length ? "바로가기는 화면이 답 아래 붙입니다." : "",
    ctx.turnFacts.noFilingForm ? NO_FORM : "find_my_form을 다시 부르지 말고 이것으로 바로 답하세요. 맞는 양식이 있으면 문서(write_document)를 쓰지 않습니다.",
  ].filter(Boolean).join(" ");
  // 낼 양식이 없으면 문서로 쓴다: 기안의 꼴과 학교 작성 규칙을 함께 준다.
  const doc = !forms.length && has("write_document") ? await officialDoc({ ...ctx, userMessage: text }) : null;
  return { links, ...(doc?.data ? { data: doc.data } : {}), mustSay: forms.length ? [stated("낼 양식", forms.map((name) => `「${name}」`).join(", "))] : [], note: [note, doc?.note].filter(Boolean).join("\n") };
};
