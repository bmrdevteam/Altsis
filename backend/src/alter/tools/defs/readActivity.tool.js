/**
 * 활동(보드 양식) 내용 읽기: 문항·보기·필수·설정. 고치지 않는다(계획 5단계, #1521).
 *
 * 「두 양식 중 응답 받기 좋은 쪽을 조언만 해 줘, 아직 고치지 마」에서 Alter가 문항을 읽을 길이 고치기 도구
 * (edit_activity를 바꿀 것 없이 부르기)뿐이라, 쓰기를 싣지 않는 조언 턴에서 "자세한 내용을 가져오지 못했다"고 답했다.
 * 읽기는 볼 수 있는 활동(submissionStatus.readableFormPairs, 화면 목록과 같은 규칙)에서 고른다.
 */

import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { gateTeacher } from "../lib/readGate.js";
import { readableFormPairs } from "../lib/submissionStatus.js";
import { questionLines } from "../lib/activityEdit.js";
import { pickTarget } from "../lib/targets.js";
import { seoulStamp } from "../lib/wallTime.js";
import { boardLabel } from "../lib/boardTargets.js";

const idText = (value) => String(value?._id ?? value ?? "");

const settingLines = (form) => {
  const s = form.settings || {};
  return [
    form.isDraft ? "비공개(작성자만 봄)" : "공개",
    s.openAt ? `시작 ${seoulStamp(s.openAt)}` : "",
    s.closeAt ? `마감 ${seoulStamp(s.closeAt)}` : "마감 없음",
    s.allowResubmit ? "다시 제출 허용" : "",
    s.allowMultipleResponses ? "여러 번 응답 허용" : "",
    s.quizMode || form.quizMode ? "퀴즈(채점)" : "",
  ].filter(Boolean);
};

/** 활동 하나를 모델이 비교할 수 있는 모양으로. */
const activityView = ({ form, board }) => ({
  id: idText(form),
  title: form.title,
  board: board ? boardLabel(board) : "",
  settings: settingLines(form),
  ...(form.description ? { description: String(form.description).slice(0, 600) } : {}),
  questions: questionLines(form),
});

export default defineTool({
  name: "read_activity",
  label: "활동 읽기",
  description: "보드 활동(설문·신청서·퀴즈 등 양식)의 문항·보기·필수 여부·공개·마감 설정을 읽습니다. 고치지 않습니다. 활동 둘을 비교할 때도 씁니다.",
  input: z
    .object({
      activities: z.array(z.string().trim().min(1).max(120)).min(1).max(3).describe("활동 이름이나 화면 목록의 활동 id, 1~3개"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: ["활동 문항은 read_activity로 보고, 고칠 때는 바꿀 것만 edit_activity에 담으세요."],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, activities: [] };
    const load = ctx.deps?.readableFormPairs || readableFormPairs;
    const { visible = [] } = await load({
      academyId: ctx.academyId,
      user: ctx.user,
      schoolRole: ctx.registration?.role || null,
      schoolId: ctx.school?._id,
      includeDrafts: true,
    });
    const read = [];
    const problems = [];
    for (const query of rawArgs.activities || []) {
      const picked = pickTarget(visible, query, {
        what: "활동",
        nameOf: (pair) => pair.form.title,
        idOf: (pair) => idText(pair.form),
        lineOf: (pair) => `「${pair.form.title}」(${pair.board ? boardLabel(pair.board) : "보드"})`,
        openId: idText(ctx.pageContext?.formId),
        again: "read_activity activities에 그 활동 id를 넣어",
      });
      if (picked.row) read.push(activityView(picked.row));
      else problems.push(picked.error);
    }
    const display = read.length ? `${read.map((one) => `「${one.title.slice(0, 30)}」`).join(", ")} 읽음` : "활동 못 찾음";
    return {
      summary: [read.length ? `활동 ${read.length}개의 문항·설정을 읽었습니다.` : "", ...problems].filter(Boolean).join("\n"),
      display,
      activities: read,
      ...(problems.length && !read.length ? { error: problems.join("\n") } : {}),
    };
  },
});
