/**
 * 활동(보드 양식) 내용 읽기: 문항·보기·필수·설정. 고치지 않는다(계획 5단계, #1521).
 *
 * 「두 양식 중 응답 받기 좋은 쪽을 조언만 해 줘, 아직 고치지 마」에서 Alter가 문항을 읽을 길이 고치기 도구
 * (edit_activity를 바꿀 것 없이 부르기)뿐이라, 쓰기를 싣지 않는 조언 턴에서 "자세한 내용을 가져오지 못했다"고 답했다.
 * 읽기는 볼 수 있는 활동(lib/activityPairs.js, 활동 탭과 같은 규칙 #1724)에서 고른다.
 */

import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { gateMember } from "../lib/readGate.js";
import { boardActivityPairs } from "../lib/activityPairs.js";
import { questionLines } from "../lib/activityEdit.js";
import { pickTarget } from "../lib/targets.js";
import { wallStamp } from "../lib/wallTime.js";
import { boardLabel } from "../lib/boardTargets.js";
import { quotedNames } from "../../core/quotedName.js";
import { countFormQuestions } from "../../../utils/formQuestions.js";
import { say } from "../../core/say.js";

const idText = (value) => String(value?._id ?? value ?? "");

const settingLines = (form, at) => {
  const s = form.settings || {};
  return [
    form.isDraft ? "비공개(작성자만 봄)" : "공개",
    form.createdAt ? `만든 시각 ${wallStamp(form.createdAt, false, at)}` : "", // 「최신순·시각」을 물으면 「정보 없음」이었다(#1873)
    s.openAt ? `시작 ${wallStamp(s.openAt, false, at)}` : "",
    s.closeAt ? `마감 ${wallStamp(s.closeAt, false, at)}` : "마감 없음",
    // 끈 설정도 적는다: 켠 것만 적어 「응답 수정 허용 여부」를 물으면 「정보 없음」이라 답했다(#1964). 이름은 양식 설정 화면 그대로.
    s.allowResubmit ? "제출 뒤 응답 수정·삭제 허용" : "제출 뒤 응답 수정·삭제 비허용",
    s.allowMultipleResponses ? "여러 번 응답 허용" : "여러 번 응답 비허용",
    s.quizMode || form.quizMode ? "퀴즈(채점)" : "",
  ].filter(Boolean);
};

/** 활동 하나를 모델이 비교할 수 있는 모양으로. */
const activityView = ({ form, board }, at) => ({
  id: idText(form),
  title: form.title,
  board: board ? boardLabel(board) : "",
  settings: settingLines(form, at),
  ...(form.description ? { description: String(form.description).slice(0, 600) } : {}),
  questionCount: countFormQuestions(form),
  questions: questionLines(form),
});

const loadVisible = async (ctx) => {
  // 활동 탭에 보이는 활동 규칙(services/boardActivityList.js). 응답 열람 규칙이 아니다(#1724).
  const load = ctx.deps?.boardActivityPairs || boardActivityPairs;
  const { visible = [] } = await load({
    academyId: ctx.academyId,
    user: ctx.user,
    schoolId: ctx.school?._id,
  });
  return visible;
};

const BOARD_LIST_MAX = 40;
/** 연 보드의 활동 목록. 목록을 줄여도 수는 전체를 준다: 앞의 것만 세어 「활동 40개」라고 답했다. */
const boardList = (pairs, problems, ctx) => {
  const shown = pairs.slice(0, BOARD_LIST_MAX);
  const open = pairs.filter(({ form }) => !form.isDraft).length;
  const lines = shown.map(({ form }) => `「${form.title}」 ${form.isDraft ? "비공개" : "공개"}, 문항 ${countFormQuestions(form)}개${form.createdAt ? `, 만든 시각 ${wallStamp(form.createdAt, false, ctx)}` : ""}`);
  const cut = pairs.length > shown.length ? ` 아래에는 앞 ${shown.length}개만 적었으니 전체 수는 ${pairs.length}개로 말하세요.` : "";
  return {
    summary: [...problems, `연 보드(${boardLabel(pairs[0].board)})에 이 사람에게 보이는 활동 ${pairs.length}개(공개 ${open}개, 비공개 ${pairs.length - open}개, 활동 탭과 같은 규칙).${cut} ${lines.join(" / ")}. 하나의 문항·설정이 필요하면 그 이름으로 다시 읽으세요.`].join("\n"),
    display: say("say.display.boardActivities", { n: pairs.length }).text,
    activities: [],
    total: pairs.length,
    boardActivities: shown.map(({ form }) => ({ id: idText(form), title: form.title, private: Boolean(form.isDraft), questions: countFormQuestions(form) })),
  };
};

const squash = (text) => String(text || "").replace(/\s+/g, "");
const viewLine = (one) =>
  `「${one.title}」(${one.board || "보드"}) 설정: ${one.settings.join(", ")}. 문항 ${one.questionCount}개(안내 글 제외): ${one.questions.length ? one.questions.join(" / ") : "없음"}`;

/**
 * 사용자가 따옴표로 부른 이름과 제목이 똑같은 활동을 턴 앞에 읽어 둔다(#1521 41R). 「두 양식 중 어느 쪽이 나은지 조언만」에서
 * 모델이 read_activity를 부르지 않고 설정 찾기만 한 뒤 「그 이름의 양식이 없다」고 일반 안내로 답했다.
 * 이름이 똑같을 때만 읽는다(비슷한 이름은 도구가 후보를 묻는다). 권한이 없거나 없으면 빈 글.
 */
const preread = async (ctx, message) => {
  const names = [...new Set(quotedNames(message).map(squash).filter(Boolean))].slice(0, 3);
  if (!names.length || !(await gateMember(ctx)).ok) return "";
  const visible = await loadVisible(ctx);
  // 이름이 똑같은 활동이 여럿이면(같은 이름으로 두 번 만들거나 복사) 그 이름을 통째로 건너뛰어, 원본·사본 비교에서
  // 아무것도 읽지 못한 채 「확인하지 못했다」고 답했다(#1521 47R). 같은 이름은 모두 읽고 id·보드로 가른다(이름당 3개까지).
  const groups = names.map((name) => visible.filter((pair) => squash(pair.form.title) === name).slice(0, 3)).filter((hits) => hits.length);
  if (!groups.length) return "";
  const lines = groups.flatMap((hits) => hits.map((hit) => `${viewLine(activityView(hit, ctx))}${hits.length > 1 ? ` (같은 이름 ${hits.length}개 중 하나, id ${idText(hit.form)})` : ""}`));
  return [
    "[활동 문항·설정(코드가 턴 앞에 미리 읽음)]",
    ...lines,
    ...(groups.some((hits) => hits.length > 1) ? ["이름이 똑같은 활동이 여럿이면 보드·id로 가르고, 어느 것인지 갈라야 답이 달라질 때만 사용자에게 물으세요."] : []),
    "이 내용으로 답할 수 있으면 read_activity를 다시 부르지 말고 이 문항·설정을 근거로 답하세요. 이 활동들은 보드 활동이며 학교 기록 양식·관리자 양식이 아닙니다.",
  ].join("\n");
};

export default defineTool({
  name: "read_activity", mcp: "read", studentData: false,
  label: "활동 읽기",
  description: "보드 활동(설문·신청서·퀴즈 등 양식)의 문항·보기·필수 여부·공개·마감 설정을 읽습니다. 활동 둘을 비교할 때도 씁니다.",
  input: z
    .object({
      activities: z.array(z.string().trim().min(1).max(120)).max(3).optional().describe("활동 이름이나 화면 목록의 활동 id. 비우면 연 보드의 활동 수·목록"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: ["활동 문항·수는 read_activity로, 고칠 때는 바꿀 것만 edit_activity에 담으세요."],
  preread,
  async handler(ctx, rawArgs = {}) {
    const gate = await gateMember(ctx);
    if (!gate.ok) return { ...gate.error, activities: [] };
    const visible = await loadVisible(ctx);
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
      if (picked.row) read.push(activityView(picked.row, ctx));
      else problems.push(picked.error);
    }
    // 이름 없이 물었거나(「이 보드에 활동 몇 개 있어?」) 하나도 못 찾았고 보드를 연 화면이면 그 보드 활동 목록을 준다(#1724).
    const boardId = idText(ctx.pageContext?.boardId);
    const onBoard = !read.length && boardId ? visible.filter((pair) => idText(pair.board) === boardId) : [];
    if (onBoard.length) return boardList(onBoard, problems, ctx);
    if (!read.length && !problems.length) problems.push(boardId ? "연 보드에 이 사람에게 보이는 활동이 없습니다(0개)." : "어느 활동인지, 어느 보드인지 이름이 필요합니다. 사용자에게 물으세요.");
    const display = read.length ? readLine(`${read.map((one) => `「${one.title.slice(0, 30)}」`).join(", ")} 읽음`, "read.activitiesRead", { list: read.map((one) => `「${one.title.slice(0, 30)}」`).join(", ") }) : "활동 못 찾음";
    return {
      summary: [read.length ? `활동 ${read.length}개의 문항·설정을 읽었습니다.` : "", ...problems].filter(Boolean).join("\n"),
      display,
      activities: read,
      ...(problems.length && !read.length ? { error: problems.join("\n") } : {}),
    };
  },
});
