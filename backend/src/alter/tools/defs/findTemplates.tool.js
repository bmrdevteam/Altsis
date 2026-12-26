/**
 * 저장된 템플릿 찾기·읽기(#2778). 화면의 템플릿 고르기 창과 같은 저장소 조건으로 이 사람에게 보이는 것만 찾는다.
 * 하나로 좁혀지면 문서는 본문과 채울 칸 번호를, 활동은 문항을 함께 준다. 템플릿 글은 다른 사람이 쓴 자료다.
 */

import { z } from "zod";
import { BOARD_ACTIVITY, BOARD_POST } from "../../../constants/templates.js";
import { quoteWith } from "../../core/particle.js";
import { shownAs } from "../../core/sayLine.js";
import { defineTool } from "../defineTool.js";
import { questionLines } from "../lib/activityEdit.js";
import { gateTeacher } from "../lib/readGate.js";
import { docOf, readDoc } from "../lib/templateDoc.js";
import { resolveTemplate, templateRow, templateScreen } from "../lib/templateFind.js";

const LIST_MAX = 12;

const readOne = (template) => {
  const row = templateRow(template);
  const display = shownAs(`템플릿 「${row.title}」 읽음`, "read.templateOne", { title: row.title });
  if (template.kind === BOARD_POST) {
    const doc = readDoc(docOf(template).content);
    return {
      summary: `「${row.title}」 문서 템플릿입니다. 채울 칸 ${doc.slotCount}개(본문의 [칸 번호: 이름표]).`,
      answerGuide: "쓰라는 요청이면 use_template에 이 id와 칸 번호별 값을 주세요. 사용자가 말하지 않은 칸은 비워 두고 답에 알리세요. 번호가 없는 빈 자리는 이 카드로 채우지 못하니 만든 뒤 문서에서 채운다고 알리세요.",
      display,
      templates: [row],
      document: doc,
    };
  }
  if (template.kind === BOARD_ACTIVITY) {
    const fields = questionLines(template.payload);
    return { summary: `「${row.title}」 활동 템플릿입니다. 문항 ${fields.length}개. 쓰라는 요청이면 use_template에 이 id를 주세요.`, display, templates: [row], questions: fields };
  }
  const screen = templateScreen(template.kind);
  return { summary: `${quoteWith(row.title, "은/는")} ${row.kind} 템플릿이라 Alter가 적용하지 않습니다. ${screen.where}에서 고릅니다.`, display, templates: [row], links: [screen.link] };
};

export default defineTool({
  name: "find_templates", mcp: "off",
  label: "템플릿 찾기",
  activity: "템플릿 찾는 중",
  description: "저장된 템플릿(문서·활동·보드·양식)을 이름이나 쓰임으로 찾고, 하나로 좁혀지면 본문과 채울 칸 번호·문항을 읽습니다.",
  input: z
    .object({
      query: z.string().trim().max(120).optional().describe("템플릿 이름이나 쓰임 낱말, 또는 id. 비우면 전체 목록"),
      ours: z.boolean().optional().describe("「우리 학교」 것이라고 했으면 true"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: ["저장된 템플릿은 find_templates로 찾고 use_template으로 씁니다."],
  // 템플릿을 말한 턴에만 싣는다(다른 턴의 고정 비용을 늘리지 않는다). 말이 빗나가면 open_work로 연다.
  include: (deps = {}) => Array.isArray(deps.work) && deps.work.includes("template"),
  async handler(ctx, { query = "", ours = false } = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, templates: [] };
    let found = await resolveTemplate(ctx, query, { ours });
    // 우리 학교 것이 없으면 「전체」까지 넓혀 비슷한 것으로만 보인다.
    if (ours && !found.template && !found.hits.length) {
      const wide = await resolveTemplate(ctx, query);
      found = { hits: [], similar: wide.hits.length ? wide.hits.slice(0, 5) : wide.similar };
    }
    if (found.template) return readOne(found.template);
    if (!found.hits.length) {
      const templates = found.similar.map(templateRow);
      return {
        summary: `${ours ? "우리 학교에는 " : ""}맞는 템플릿이 없습니다.${templates.length ? ` 비슷한 것 ${templates.length}개를 보입니다.` : ""}`,
        answerGuide: templates.length ? "맞는 것이 없다고 먼저 말하고, 비슷한 것을 이름과 공유 범위로 보여 고르게 하세요." : "없다고 말하고, 템플릿 없이 새로 써도 되는지 물으세요.",
        display: shownAs("맞는 템플릿 없음", "read.templatesNone"),
        templates,
      };
    }
    const templates = found.hits.slice(0, LIST_MAX).map(templateRow);
    return {
      summary: `템플릿 ${found.hits.length}개${found.hits.length > templates.length ? ` 가운데 ${templates.length}개` : ""}입니다. 하나를 읽으려면 query에 그 id를 넣으세요.`,
      ...(query ? { answerGuide: "맞는 것이 여럿이면 대신 고르지 말고 이름·종류·공유 범위로 보여 사용자가 고르게 하세요." } : {}),
      display: shownAs(`템플릿 ${found.hits.length}개`, "read.templates", { n: found.hits.length }),
      templates,
    };
  },
});
