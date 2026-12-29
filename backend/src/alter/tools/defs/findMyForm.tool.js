/**
 * 내가 낼 수 있는 보드 양식(신청서·기안·결석계)을 찾아 쓰는 화면을 연다.
 * 신청서·기안은 새 문서가 아니라 학교에 이미 있는 양식에 내는 글이다. 양식을 찾지 않고 문서를 쓰거나
 * 날짜·장소부터 물으면 교사가 그 글을 다시 옮겨 적어야 한다(2026-12-11 측정: 현장체험학습 신청서).
 * 범위와 권한은 보드 할 일과 같은 로더(schoolTodos)와 서버가 제출을 막는 판정(canRespondForm)을 그대로 쓴다.
 */

import { shownAs } from "../../core/sayLine.js";
import { z } from "zod";
import { isSafeAppPath } from "../../../services/alterGuideLinks.js";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { clip, compact } from "../lib/compact.js";
import { wallStamp } from "../lib/wallTime.js";
import { pickFilingForms, respondPath } from "../lib/formFinder.js";
import { isFormalForm, takesAnyFiling } from "../lib/formalResponse.js";
import { FILING_WORD_RE, isFamilyForm } from "../../routing/rules/filingWords.js";
import { isFilingRequest } from "../../routing/rules/intent.js";
import { adminFormElsewhere, adminFormNoResponses } from "../lib/adminForms.js";
import { hasApproval, loadFilingPairs } from "../lib/filingForms.js";
import { answerGuide as fieldList, cannotSubmitFor } from "../lib/responseAnswers.js";
import { isWeekdayForm } from "../lib/respondTarget.js";
import { isStudentCtx } from "../lib/readGate.js";
import { recordFormElsewhere } from "../lib/recordFormFind.js";
import { say } from "../../core/say.js";

const idText = (value) => String(value?._id ?? value ?? "");

/**
 * 기안은 결재받는 글이라 결재 칸이 있는 양식에서만 고른다. 학교는 보통 「결재 시스템」 같은 양식 하나에 모든 기안을 올려서
 * 제목에 이번 일(「과학 재료 구입」)이 없다. 이름이 맞는 결재 양식이 없으면 본문을 자유롭게 쓰는 결재 양식을 준다(2026-12-26 forms 측정).
 * 교사의 특강·체험학습 실시 기안이 학생용 「교외 체험학습 신청」(담임 승인, 보호자 확인)에 들어갔다(2026-12-29 chain·teacher 측정):
 * 「2학년 62명」이 보드 이름 「2학년 1반」과 맞아서였다. 기안은 제목으로만 고르고 학생용 양식은 뺀다.
 */
const pickFor = (all, query, said, student) => {
  if (!FILING_WORD_RE.test(`${query} ${said}`)) return pickFilingForms(all, query);
  const pairs = student ? all : all.filter((pair) => !isFamilyForm(pair.form));
  const named = pickFilingForms(pairs.filter((pair) => hasApproval(pair.form)), query, { byTitle: true });
  if (named.kind === "one" || named.kind === "many") return named;
  const any = pairs.filter((pair) => pair.check.allowed && takesAnyFiling(pair.form)).slice(0, 5);
  if (any.length) return { kind: any.length === 1 ? "one" : "many", pairs: any, any: true };
  // 결재 칸이 없는 활동은 제목이 기안·품의일 때만 본다: 「실시 계획」이 학생 과제 「모둠 자료 조사 계획서」와 맞아 문서를 쓰지 않고 되물었다.
  return pickFilingForms(student ? pairs : pairs.filter((pair) => FILING_WORD_RE.test(pair.form?.title || "")), query, { byTitle: true });
};

const FILLER = "submit_form_response";
/** 이번 턴에 내기 도구를 쓸 수 있는가. 없으면 연다. */
const openFiller = async (ctx) => {
  const facts = ctx.turnFacts;
  if (facts.hasTool?.(FILLER)) return true;
  return typeof facts.openTool === "function" && Boolean((await facts.openTool(ctx, FILLER).catch(() => null))?.ok);
};

export default defineTool({
  name: "find_my_form", mcp: "read", studentData: false,
  label: "양식 찾기",
  description: "내가 낼 보드 양식(신청서·기안·결석계)이나 관리자가 저장한 양식을 찾아 그 화면 바로가기를 줍니다.",
  input: z.object({ query: z.string().min(1).max(120) }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: ["신청서·기안·결석계는 find_my_form으로 낼 양식부터 찾으세요."],
  async handler(ctx, rawArgs = {}) {
    // 한 턴에 같은 찾기를 되풀이하지 않는다(3차 측정: 같은 결과로 두 번 불러 단계·비용이 늘었다).
    if (ctx.turnFacts?.formResult) {
      return { ...ctx.turnFacts.formResult, summary: `이번 턴에 이미 찾았습니다. ${ctx.turnFacts.formResult.summary}` };
    }
    if (ctx.turnFacts) ctx.turnFacts.formLookedUp = true;
    const remember = (result) => {
      if (ctx.turnFacts) ctx.turnFacts.formResult = result;
      return result;
    };
    const query = String(rawArgs.query || "").trim().slice(0, 120);
    const school = ctx.school;
    const user = ctx.user;
    if (!query) return { summary: "찾을 양식 이름이 필요합니다.", error: "찾을 양식 이름이 필요합니다.", forms: [] };
    if (!school || !user || !ctx.academyId) return { summary: "낼 수 있는 양식 없음", forms: [] };
    try {
      const pairs = await loadFilingPairs(ctx);
      const picked = pickFor(pairs, query, ctx.userMessage ?? ctx.message ?? "", isStudentCtx(ctx));
      if (picked.kind === "vague") {
        return remember({
          summary: "무엇을 내는 양식인지 요청에 없습니다.",
          answerGuide: "양식을 나열하지 말고 어떤 신청·기안인지(예: 현장체험학습, 조퇴) 한 문장으로 물으세요.",
          display: say("say.display.formUnclear").text,
          forms: [],
        });
      }
      if (picked.kind === "none") {
        // 보드에 없는 이름이 관리자가 저장한 관리자 양식이면 그 양식 화면으로 보낸다(#804: 채팅에서 저장한
        // 양식을 "다시 찾아 열어"라고 하면 문서함만 보고 없다고 답했다).
        // 그 관리자 양식에 응답을 내려는 말이면 고치기 길이 아니라 응답 기능이 없다는 사실을 준다(#1195).
        const filing = isFilingRequest(ctx.userMessage ?? ctx.message ?? "");
        const noAnswers = filing ? await adminFormNoResponses(ctx, query) : null;
        if (noAnswers) return remember({ ...noAnswers, forms: [] });
        // 학교 기록 양식 항목(학교 관리 「기록」 탭)이면 그 탭으로 보낸다(#846 45R).
        const record = filing ? null : await recordFormElsewhere(ctx, query);
        if (record) return remember({ ...record, forms: [] });
        const elsewhere = await adminFormElsewhere(ctx, query);
        if (elsewhere) return remember({ ...elsewhere, display: say("say.display.adminForm").text, forms: [] });
        // 학부모·학생에게 안내하는 답을 쓰는 중이면 "담당 선생님께 보드를 열어 달라" 같은 사용자용 길을
        // 그 답장에 섞었다(2026-12-11 하루 평가 2차 5번, 사용자가 담임인데 학부모에게 하듯). 사용자가 직접 내는 요청일 때만 두 길을 준다.
        if (!filing) {
          return remember({
            summary: "보드에 이 일에 맞는 양식이 없습니다.",
            answerGuide: "사용자가 직접 내는 요청이 아니므로 양식·보드 이야기는 답과 답장 초안에 넣지 말고, 규정에 적힌 절차만 말하세요.",
            display: say("say.display.formNone").text,
            forms: [],
          });
        }
        if (ctx.turnFacts && !isStudentCtx(ctx)) ctx.turnFacts.noFilingForm = true;
        // 맞지 않는 양식은 이름도 바로가기도 주지 않는다. 대신 다음 길 두 가지를 준다.
        return remember({
          summary: "내가 낼 수 있는 양식 가운데 이 요청에 맞는 것이 없습니다.",
          answerGuide: !isStudentCtx(ctx)
            ? "맞는 결재 양식이 보드에 없다고 한 줄로만 알리고, 요청에 쓸 내용이 있으면 write_document로 바로 쓰세요. 날짜·목적처럼 꼭 필요한 것이 거의 없을 때만 한 번에 묻고 문서로 써 주겠다고 하세요. 사용자는 교직원이니 선생님께 요청하라고 하지 마세요."
            : "다른 양식을 나열하지 말고, 학교 양식이 보드에 없다고 한 문장으로 말한 뒤 두 길을 제안하세요: 담당 선생님께 보드에 양식을 열어 달라고 하기, 또는 필요한 내용(날짜·장소·목적 등)을 받아 문서 초안으로 쓰기. 문서 초안은 write_document로 씁니다.",
          display: say("say.display.formNone").text,
          forms: [],
        });
      }
      const forms = picked.pairs.map((pair) =>
        compact({
          form: clip(pair.form.title, 80),
          board: clip(pair.board.name, 80),
          created: pair.form.createdAt ? wallStamp(pair.form.createdAt, false, ctx) : undefined, // 만든 시각: 「최신순」에 쓴다(#1873 74R)
          approval: hasApproval(pair.form) ? true : undefined,
          id: pair.check.allowed && !cannotSubmitFor(pair.form, { weekday: isWeekdayForm(pair.form) }) ? idText(pair.form) : undefined, // submit_form_response의 activity
          closed: pair.check.allowed ? undefined : pair.check.message,
        })
      );
      const links = picked.pairs
        .filter((pair) => pair.check.allowed)
        .map((pair) => ({
          kind: "page",
          title: clip(pair.form.title, 40),
          path: respondPath(idText(pair.board), idText(pair.form)),
          // 그 화면에서 응답 초안을 이어 쓰므로 원래 요청을 바로가기에 싣는다(#808).
          continues: true,
        }))
        .filter((link) => isSafeAppPath(link.path))
        .slice(0, 3);
      // 업무 갈래에 「신청」이 없어 내기 도구가 빠진 턴에서 「대신 낼 수 없다」고 답했다(2026-12-30 requests 측정). 낼 양식을 찾았으면 도구를 연다.
      const fills = picked.kind === "one" && forms[0].id && ctx.turnFacts && (await openFiller(ctx));
      const plainForm = fills && !isFormalForm(picked.pairs[0].form);
      const summary =
        picked.kind === "one"
          ? `「${forms[0].form}」(${forms[0].board}) 양식입니다. ${
              picked.any ? "이 학교에서 여러 기안에 두루 쓰는 결재 양식이라 이번 기안도 여기에 냅니다. " : ""
            }${
              forms[0].closed
                ? `지금은 낼 수 없습니다: ${forms[0].closed}`
                : plainForm ? "" : "아래 바로가기로 열어 내용을 채우고 제출하면 됩니다."
            }`
          : `맞는 양식이 ${forms.length}개입니다.`;
      const answerGuide =
        picked.kind === "one"
          ? forms[0].closed
            ? undefined
            : plainForm
              ? `이 양식에 내 달라는 말이면 화면에서 쓰라고 하지 말고 submit_form_response를 activity "${forms[0].id}"와 answers로 부르세요: 확인 카드로 냅니다. 말하지 않은 필수 칸만 한 번에 물으세요. 채울 칸:\n${fieldList(picked.pairs[0].form)}`
            : fills
              ? `내용을 채워 내려면 submit_form_response를 activity "${forms[0].id}"로 부르세요(값 없이 부르면 채울 자리를 줍니다).`
              : "그 화면 Alter 입력란에 지금 요청이 채워져 있어 바로 응답 초안을 써 드립니다."
          : "어느 것인지 고르게 하세요.";
      return remember({
        summary,
        answerGuide,
        display: picked.kind === "one" ? shownAs(`「${forms[0].form}」`, "read.formOne", { title: String(forms[0].form) }) : say("say.display.forms", { n: forms.length }).text,
        forms,
        links,
      });
    } catch (err) {
      logger.error(`alter find_my_form: ${err.message}`);
      return { summary: "양식을 찾지 못했습니다.", error: "양식을 찾지 못했습니다.", forms: [] };
    }
  },
});
