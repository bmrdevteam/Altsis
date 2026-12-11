/**
 * 활동(양식)에 들어온 응답을 문항별로 세어 정리한다. 읽기만 한다.
 *
 * "설문 결과 정리해 줘", "퀴즈에서 많이 틀린 문항", "학생들이 서술형에 뭐라고 썼어?"는 응답 시트를 열어
 * 하나씩 세야 했다(2026-12-12 네 기둥 평가: 응답 읽고 정리 닿지 않음). 범위는 제출 현황과 같다
 * (내가 맡거나 관리하는 수업 보드, 기록 전체를 이미 보는 교사 보드). 행은 화면의 응답 목록 API
 * (altSheetRows.find)를 같은 사용자로 불러 받아, 보이는 칸·행 범위가 화면과 같다. 세기는 코드가 한다.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { notInEvent } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";
import { gateTeacher } from "../lib/readGate.js";
import { digestResponses } from "../lib/responseDigest.js";
import { pickSubmissionMatches, readableFormPairs } from "../lib/submissionStatus.js";

const ROW_CAP = 500;
const idText = (value) => String(value?._id ?? value ?? "");

const input = z
  .object({
    activity: z.string().trim().max(120).optional().describe("활동(양식) 이름. 비우면 지금 화면의 활동"),
    question: z
      .union([z.number().int().min(1).max(200), z.string().trim().min(1).max(200)])
      .optional()
      .describe("한 문항만 자세히 볼 때 번호 또는 문항 글"),
  })
  .strict();

const fail = (summary) => ({ summary, error: summary });

/** 이름 또는 지금 화면으로 활동 하나를 고른다. */
export const pickReadableForm = async (ctx, activity) => {
  const load = ctx.deps?.readableFormPairs || readableFormPairs;
  const { visible, hiddenClass } = await load({
    academyId: ctx.academyId,
    user: ctx.user,
    schoolRole: ctx.registration?.role || null,
    schoolId: ctx.school?._id,
    includeDrafts: true,
  });
  const name = String(activity || "").trim();
  if (!name) {
    const pageForm = idText(ctx.pageContext?.formId);
    const hit = pageForm && visible.find((pair) => idText(pair.form._id) === pageForm);
    return hit ? { pair: hit } : { error: "어느 활동의 응답인지 activity에 활동 이름을 넣어 다시 부르세요." };
  }
  const picked = pickSubmissionMatches(visible, name);
  if (picked.kind === "one" || (picked.kind === "board" && picked.pairs.length === 1)) return { pair: picked.pairs[0] };
  if (picked.kind === "many" || picked.kind === "board") {
    const names = picked.pairs.slice(0, 6).map((pair) => `「${pair.board?.name}/${pair.form?.title}」`);
    return { error: `${quoteWith(name.slice(0, 40), "이/가")} 들어간 활동이 여럿입니다: ${names.join(", ")}. 사용자에게 어느 것인지 물으세요.` };
  }
  if (pickSubmissionMatches(hiddenClass, name).kind !== "none") {
    return { error: "그 활동은 다른 선생님 수업에 있어 응답을 볼 수 없습니다. 담당 선생님께 부탁하도록 안내하세요." };
  }
  return { error: `${quoteWith(name.slice(0, 40), "이/가")} 들어간, 내가 응답을 볼 수 있는 활동이 없습니다. 맡거나 관리하는 수업 보드와 기록 전체를 보는 교사 보드의 활동만 볼 수 있습니다.` };
};

export default defineTool({
  name: "read_form_responses",
  label: "응답 정리",
  activity: "응답 세는 중",
  description:
    "활동(설문·퀴즈·신청서)에 들어온 응답을 문항별로 세어 줍니다: 보기별 인원, 숫자 평균, 퀴즈 점수·정답률, 서술 답 원문. 안 낸 사람은 get_form_submission_status입니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  // 학생 이름과 답 원문이 나오므로 남이 보낸 글로 도는 이벤트 실행에는 주지 않는다(학생 명단과 같다).
  promptHints: ["활동 응답 정리·결과는 read_form_responses입니다."],
  include: (deps = {}) => notInEvent(deps) && wantsBoardWork(deps, "form", "approval"),
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return gate.error;
    try {
      const chosen = await pickReadableForm(ctx, rawArgs.activity);
      if (chosen.error) return fail(chosen.error);
      const { form, board } = chosen.pair;
      const find = ctx.deps?.findSheetRows || (await import("../../../controllers/altSheetRows.js")).find;
      const body = await callController(find, {
        user: ctx.user,
        query: { form: String(form._id) },
        label: "응답 불러오기",
        forbidden: "이 활동의 응답을 볼 권한이 없습니다.",
      });
      const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, ROW_CAP);
      const where = `「${board?.name || "보드"}」 보드의 「${form.title}」${form.isDraft ? "(비공개)" : ""}`;
      if (!rows.length) {
        // 응답이 없는 까닭이 비공개면 그 사실을 함께 준다(측정: "응답 없음"만 답해 다음 할 일이 빠졌다).
        const why = form.isDraft ? " 비공개 활동이라 학생에게 아직 보이지 않습니다. 공개는 사용자가 원할 때 change_setting(activity.visibility)으로 합니다." : "";
        return { summary: `${where}에 아직 제출된 응답이 없습니다.${why}`, respondents: 0 };
      }
      const digest = digestResponses({ form, rows, question: rawArgs.question });
      if (digest.error) return fail(digest.error);
      const count = digest.people === rows.length ? `${rows.length}명` : `${rows.length}개(${digest.people}명)`;
      return {
        summary: `${where} 제출 응답 ${count}${body.rows.length > ROW_CAP ? `(앞 ${ROW_CAP}개만 셈)` : ""}입니다. 수는 코드가 센 값이니 그대로 쓰고, 서술 답은 비슷한 것끼리 묶어 요약하세요.\n${digest.lines.join("\n")}`,
        respondents: rows.length,
        ...(digest.quiz ? { quiz: digest.quiz } : {}),
      };
    } catch (err) {
      if (err instanceof AlterError) return fail(err.message);
      logger.error(`alter read_form_responses: ${err.message}`);
      return fail("응답을 불러오지 못했습니다.");
    }
  },
});
