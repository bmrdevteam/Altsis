/**
 * 내가 낼 수 있는 보드 양식(신청서·기안·결석계)을 찾아 쓰는 화면을 연다.
 * 신청서·기안은 새 문서가 아니라 학교에 이미 있는 양식에 내는 글이다. 양식을 찾지 않고 문서를 쓰거나
 * 날짜·장소부터 물으면 교사가 그 글을 다시 옮겨 적어야 한다(2026-12-11 측정: 현장체험학습 신청서).
 * 범위와 권한은 보드 할 일과 같은 로더(schoolTodos)와 서버가 제출을 막는 판정(canRespondForm)을 그대로 쓴다.
 */

import { z } from "zod";
import { loadAccessibleAltBoardFormsContext } from "../../../services/schoolTodos.js";
import { canRespondForm } from "../../../services/altForms.js";
import { isSafeAppPath } from "../../../services/alterGuideLinks.js";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { clip, compact } from "../lib/compact.js";
import { pickFilingForms, respondPath } from "../lib/formFinder.js";

const idText = (value) => String(value?._id ?? value ?? "");

export default defineTool({
  name: "find_my_form",
  label: "낼 양식",
  description: "내가 낼 수 있는 보드 양식(신청서·기안·결석계)을 찾아 쓰는 화면 바로가기를 줍니다.",
  input: z.object({ query: z.string().min(1).max(120) }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: ["신청서·기안·결석계는 find_my_form으로 낼 양식부터 찾으세요."],
  async handler(ctx, rawArgs = {}) {
    if (ctx.turnFacts) ctx.turnFacts.formLookedUp = true;
    const query = String(rawArgs.query || "").trim().slice(0, 120);
    const school = ctx.school;
    const user = ctx.user;
    if (!query) return { summary: "찾을 양식 이름이 필요합니다.", error: "찾을 양식 이름이 필요합니다.", forms: [] };
    if (!school || !user || !ctx.academyId) return { summary: "낼 수 있는 양식 없음", forms: [] };
    try {
      const load = ctx.deps?.loadAccessibleAltBoardFormsContext || loadAccessibleAltBoardFormsContext;
      const seasonId = String(ctx.seasonId || ctx.season?._id || "") || null;
      const found = await load(ctx.academyId, school, user, seasonId);
      const boards = new Map((found?.boards || []).map((board) => [idText(board), board]));
      const now = ctx.now instanceof Date ? ctx.now : new Date();
      const pairs = (found?.forms || [])
        .filter((form) => form.kind !== "app")
        .map((form) => ({ form, board: boards.get(idText(form.board)) }))
        .filter((pair) => pair.board)
        .map((pair) => ({ ...pair, check: canRespondForm(pair.form, pair.board, user, now, found?.schoolRole || null) }))
        .filter((pair) => pair.check.allowed || pair.check.message !== "이 양식의 멤버가 아닙니다.");
      const picked = pickFilingForms(pairs, query);
      if (picked.kind === "none") {
        return {
          summary:
            "내가 낼 수 있는 양식 가운데 맞는 것이 없습니다. 양식 이름을 확인하거나, 양식이 없으면 담당 선생님께 보드에 양식을 열어 달라고 하도록 안내하세요. 양식 없이 문서로 쓰기를 원하면 그때 쓰세요.",
          forms: [],
        };
      }
      const forms = picked.pairs.map((pair) =>
        compact({
          form: clip(pair.form.title, 80),
          board: clip(pair.board.name, 80),
          approval: (pair.form.fields || []).some((field) => field?.type === "approval") ? true : undefined,
          closed: pair.check.allowed ? undefined : pair.check.message,
        })
      );
      const links = picked.pairs
        .filter((pair) => pair.check.allowed)
        .map((pair) => ({
          kind: "page",
          title: clip(pair.form.title, 40),
          path: respondPath(idText(pair.board), idText(pair.form)),
        }))
        .filter((link) => isSafeAppPath(link.path))
        .slice(0, 3);
      const summary =
        picked.kind === "one"
          ? `「${forms[0].form}」(${forms[0].board}) 양식입니다. ${
              forms[0].closed
                ? `지금은 낼 수 없습니다: ${forms[0].closed}`
                : "아래 바로가기로 열어 내용을 채우고 제출하면 됩니다. 그 화면에서 Alter를 열면 응답 초안을 써 드립니다."
            }`
          : `맞는 양식이 ${forms.length}개입니다. 어느 것인지 고르게 하세요.`;
      return { summary, forms, links };
    } catch (err) {
      logger.error(`alter find_my_form: ${err.message}`);
      return { summary: "양식을 찾지 못했습니다.", error: "양식을 찾지 못했습니다.", forms: [] };
    }
  },
});
