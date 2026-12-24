/**
 * 보드 활동(양식)에 내 응답을 낸다. 확인 카드에 낼 답을 보이고, 누르면 화면과 같은 응답 저장 컨트롤러로 낸다(#1362).
 *
 * 전에는 응답을 낼 도구가 없어 「지금 연 활동에 내 응답으로 '파랑0829'를 제출해 줘」에 「직접 제출하는 기능을
 * 지원하지 않는다」고만 답했고, 활동이 비공개라 못 내는 것인지도 말하지 못했다. 값의 꼴·검사는
 * tools/lib/responseAnswers.js, 활동 고르기와 낼 수 있는지는 tools/lib/respondTarget.js가 한다.
 * 파일·서명·결재 같은 칸이 있는 활동은 내지 않고 응답 화면 바로가기를 준다(그 화면에서 응답 초안이 칸을 채운다).
 */

import { openTitle, sayParts } from "../../core/say.js";
import { z } from "zod";
import { canModifyForm } from "../../../services/altForms.js";
import { AlterError } from "../../core/errors.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { respondPath } from "../lib/formFinder.js";
import { buildResponseData, cannotSubmitFor } from "../lib/responseAnswers.js";
import { closedReason, isWeekdayForm, pickRespondForm, priorResponse } from "../lib/respondTarget.js";
import { readSheetRow } from "../lib/savedRead.js";

const answer = z.string().max(4000);

const input = z
  .object({
    activity: z.string().trim().max(120).optional().describe("활동 이름·id. 비우면 연 화면의 활동"),
    answers: z
      .array(
        z
          .object({
            question: z.string().trim().max(200).optional().describe("문항 번호나 글. 칸이 하나면 비움"),
            answer: answer.describe("말한 답 그대로(여럿은 쉼표, 체크 예·아니오, 날짜 YYYY-MM-DD)"),
          })
          .strict()
      )
      .min(1)
      .max(50),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const fail = (summary) => ({ error: "INVALID_INPUT", summary });
const where = (hit) => `「${hit.board.name}」 보드의 활동 「${hit.form.title}」`;

const controllers = async (ctx) => ctx.deps?.sheetRowControllers || (await import("../../../controllers/altSheetRows.js"));

const screenLink = (hit) => ({
  kind: "page",
  title: `「${String(hit.form.title).slice(0, 30)}」 응답 화면`,
  path: respondPath(idText(hit.board), idText(hit.form)),
  continues: true,
});

export default defineTool({
  name: "submit_form_response", mcp: "off",
  label: "응답 내기",
  activity: "응답 내는 중",
  description:
    "보드 활동(퀴즈·설문·신청)에 내 응답을 확인 카드로 냅니다(낸 응답 고치기도). 낼 수 없으면(비공개·마감) 까닭을 줍니다.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  promptHints: ["활동에 내 응답 제출: submit_form_response."],
  include: (deps = {}) => wantsBoardWork(deps, "form"),
  async propose(ctx, data) {
    const picked = await pickRespondForm(ctx, data.activity);
    if (picked.error) return fail(picked.error);
    const { hit } = picked;
    const lead = `${where(hit)}${picked.note ? `(${picked.note})` : ""}`;
    if (!hit.check.allowed) {
      if (!hit.form.isDraft) return fail(`${lead}: ${closedReason(hit.check)}`);
      // 비공개라 못 내면, 공개로 바꿀 수 있는 사람(작성자)에게는 그 활동 id를 넣은 공개 카드를 바로 내게 한다(#1362).
      // 이름으로 다시 찾다가 놓치면 모델이 「권한이 없다」고 답했다. 바꿀 수 없는 사람에게는 누가 바꾸는지만 알린다.
      if (!canModifyForm(hit.form, hit.board, ctx.user)) return fail(`${lead}: ${closedReason(hit.check)} 공개로 바꾸는 것은 활동 작성자(${hit.form.creatorName || "만든 사람"})만 할 수 있습니다.`);
      const offer = { tool: "change_setting", card: true, text: `${lead}: 공개(게시)로 바꾸면 응답을 낼 수 있습니다. change_setting setting "activity.visibility", value "공개", target "${idText(hit.form)}"` };
      return { ...fail(`${lead}: ${closedReason(hit.check)} 이 계정은 작성자라 공개로 바꿀 수 있습니다.`), offer };
    }
    const why = cannotSubmitFor(hit.form, { weekday: isWeekdayForm(hit.form) });
    if (why) {
      return {
        read: true,
        summary: `${lead}: ${why} Alter가 대신 내지 않습니다. 아래 응답 화면 바로가기를 주세요(그 화면에서 응답 초안이 칸을 채우고, 제출은 사용자가 합니다).`,
        links: [screenLink(hit)],
      };
    }
    const prior = await priorResponse(ctx, hit.form);
    if (prior.kind === "done") return fail(`${lead}: 이미 응답을 냈고 이 활동은 다시 내기(재제출)를 받지 않습니다.`);
    const built = buildResponseData(hit.form, data.answers);
    if (built.error) return fail(`${lead}: ${built.error}`);
    const replace = prior.kind === "replace" ? " 이미 낸 내 응답을 이 답으로 바꿉니다." : "";
    return {
      // 글자는 전과 같다. 조각마다 종류를 붙인다(답 줄은 사용자 글이라 값으로). 고른 까닭(note)이 붙으면 원문도 펼쳐 볼 수 있다.
      summary: sayParts(`${lead}에 내 응답을 냅니다.${replace} ${built.lines.join(" / ")}. 내면 활동 담당자가 응답을 봅니다.`, [
        ["say.summary.responseSubmit", { board: hit.board.name, title: hit.form.title }],
        picked.note ? null : undefined,
        replace ? ["say.note.responseReplace"] : undefined,
        ["say.part.answers", { list: built.lines.join(" / ") }],
        ["say.note.responseSeen"],
      ]),
      input: { activity: idText(hit.form), answers: data.answers },
    };
  },
  async commit(ctx, data) {
    const picked = await pickRespondForm(ctx, data.activity);
    if (picked.error) throw new AlterError("NOT_FOUND", 404, picked.error);
    const { hit } = picked;
    if (!hit.check.allowed) throw new AlterError("FORBIDDEN", 403, closedReason(hit.check));
    const built = buildResponseData(hit.form, data.answers);
    if (built.error) throw new AlterError("INVALID_INPUT", 400, built.error);
    const api = await controllers(ctx);
    const made = await callController(api.create, {
      user: ctx.user,
      body: { form: idText(hit.form), data: built.data },
      label: "응답 제출",
      forbidden: "이 활동에 응답을 낼 권한이 없습니다.",
    });
    const id = idText(made?.row);
    return {
      summary: `「${hit.form.title}」에 내 응답을 냈습니다: ${built.lines.join(" / ")}.`,
      links: [{ ...screenLink(hit), title: openTitle(hit.form.title), continues: undefined }],
      refresh: "boards",
      ...(id ? { expect: { id, data: built.data } } : {}),
    };
  },
  // 저장 뒤 다시 읽기(#879): 낸 응답이 남았고 값이 낸 대로인지.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.id) return null;
    const row = await readSheetRow(ctx.academyId, expect.id);
    if (!row || row.isActive === false) return { ok: false, note: "낸 응답을 찾지 못했습니다." };
    const saved = row.data || {};
    const same = Object.entries(expect.data).every(([key, value]) => JSON.stringify(saved[key]) === JSON.stringify(value));
    return same ? { ok: true } : { ok: false, note: "저장된 응답 값이 낸 값과 다릅니다." };
  },
});
