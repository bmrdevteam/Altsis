/**
 * 보드에 활동(퀴즈·설문·신청·과제)을 비공개 초안으로 만든다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 화면 밖에서 만든 활동 초안은 반영할 곳이 없어 교사가 활동 화면을 열고 다시 말해야 했다
 * (2026-12-12 네 기둥 평가: 보드·양식 41가지 중 10가지만 Alter가 끝까지 함). 저장은 화면의 활동 만들기
 * API(altForms.create)를 같은 사용자로 불러, 권한·검사·시트 만들기가 화면과 똑같다.
 * 기본은 비공개다. 공개하면 보드 구성원의 할 일·알림에 들어가므로, 사용자 말이 이 활동을 공개하라고 할 때만
 * 카드에 「만들고 바로 공개」를 적고 같은 저장(altForms.create isDraft:false)으로 공개한다(#1485: 「두 활동 모두 공개해 줘」에
 * 공개가 카드에 빠졌다). 같은 보드의 같은 이름 새 활동을 다시 부르면 카드의 앞 항목을 바꾼다(target, #788).
 */

import { editPath } from "../lib/screenPaths.js";
import { openTitle, sayParts } from "../../core/say.js";
import { z } from "zod";
import { activityToolExemplar } from "../../core/activityExemplars.js";
import { asksToWrite } from "../../routing/rules/intent.js";
import { AlterError } from "../../core/errors.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { verifySavedForm } from "../lib/savedRead.js";
import { boardChoiceNote, boardLabel, loadActivityTargets, pickBoard, pickBoardFor } from "../lib/boardTargets.js";
import { chooseBoardAsk, missingBoardAsk } from "../lib/saidBoard.js";
import { activityBody, activityCardSummary, activityCardTable, activityDraftText, activitySpecShape, explainNote, kindSaid, pointsSaid, requiredSaid, requiredNote, specIssue } from "../lib/activitySpec.js";
import { openSlots, slotQuestionNote } from "../lib/activitySlots.js";
import { paperNote } from "../../core/testItems.js";
import { choicesNote } from "../../core/givenChoices.js";
import { quoteWith } from "../../core/particle.js";
import { findActivities } from "../lib/editableActivity.js";
import { wordsAbout } from "../../core/quotedName.js";
import { asksToPublishNew, draftInsteadNote, withFollowUp } from "../lib/publishAsk.js";
import { madeByHome } from "../lib/resumeGuard.js";
import { countFormQuestions } from "../../../utils/formQuestions.js";

const input = z
  .object({
    board: z.string().trim().max(60).optional().describe("보드 이름(비우면 지금 연 보드)"),
    ...activitySpecShape,
    // 코드가 사용자 말로 정해 카드에 싣는 값(모델이 넣어도 propose가 사용자 말대로 다시 정한다).
    // 참/거짓이 아닌 값(「비공개」 등)으로 되돌리면 카드 하나에 모델을 한 번 더 부른다(2026-12-27 tc-card-fix 6번 중 3번). 없는 것으로 본다.
    publish: z.boolean().optional().catch(undefined),
  })
  .strict();


const loadTargets = (ctx) => (ctx.deps?.loadActivityTargets || loadActivityTargets)(ctx);

/** 보드가 아직 없는 수업이면 카드 앞에 붙이는 말. 수강생이 응답자로 들어가는 것을 누르기 전에 알린다. */
const courseBoardNote = (target) =>
  target?.course
    ? `「${boardLabel(target)}」 수업 보드가 아직 없어 먼저 만듭니다(수업 담당 교사는 관리자, 수강생 ${Number(target.students) || 0}명은 응답자). `
    : "";

const squash = (text) => String(text || "").replace(/\s+/g, "");

/**
 * 고를 보드에 이름이 똑같은 활동이 이미 있으면 그 활동. 「방금 만든 양식에 연락처 칸 추가해 줘」가 새 활동을
 * 또 만들어 같은 이름 양식이 둘이 됐다(#845). 같은 보드의 같은 이름은 새로 만들지 않고 고치기로 돌린다.
 */
const sameTitleOnBoard = async (ctx, board, title) => {
  if (!board?._id || board.course || !squash(title)) return null;
  const rows = await findActivities(ctx, String(title).slice(0, 80));
  return rows.find((row) => String(row.board?._id) === String(board._id) && squash(row.form?.title) === squash(title)) || null;
};

const onBoardPage = (page) => Boolean(page?.boardId || page?.formId);
const boardName = (row) => `「${row.board?.name || row.board?.title || "보드"}」 보드`;

export const sameTitleNote = (row) => {
  const asked = countFormQuestions(row.form);
  return `${boardName(row)}에 이름이 같은 활동 「${row.form.title}」(${row.state}, 문항 ${asked}개)이 이미 있어 새로 만들지 않았습니다. 그 활동에 칸·문항을 더하거나 바꾸려는 말이면 edit_activity(activity "${row.pick}")로 고치세요. 정말 하나 더 만들려는 말이면 다른 이름을 정해 다시 만드세요.`;
};

const createActivity = defineTool({
  name: "create_activity", mcp: "confirm",
  // MCP(학교 밖 AI 앱)는 비공개 활동으로만 제안한다. 사용자가 Altsis에서 확인을 눌러야 저장된다.
  mcpFixed: { publish: false },
  label: "활동 만들기",
  activity: "활동 만드는 중",
  description:
    "보드에 활동(퀴즈·설문·신청·과제)을 문항까지 채워 비공개로 만듭니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: [
    "보드에 활동·퀴즈·설문·신청을 새로 만들어 달라면 create_activity로 문항까지 모두 채워 만드세요.",
    "방금 만든(또는 이미 있는) 활동에 칸·문항을 더하거나 고쳐 달라면 create_activity가 아니라 edit_activity입니다.",
  ],
  // 보드·활동 이야기이거나 보드 화면일 때만 싣는다(문항 스키마가 커서 매 턴 실으면 다른 일에 쓸 자리가 준다).
  include: (deps = {}) => wantsBoardWork(deps, "form"),
  // 새로 만드는 말에 종류(퀴즈·설문)가 있으면 그 종류의 견본 한 편을 먼저 보인다(활동 스킬과 같은 견본).
  preread: async (_ctx, message) => {
    const facts = asksToWrite(message) ? activityToolExemplar(kindSaid({ title: "", questions: [{ type: "radio" }] }, message).kind) : "";
    return facts ? { facts, factsMax: facts.length } : "";
  },
  async propose(ctx, rawData) {
    // 사용자가 따옴표로 준 이름은 그대로(#1194, 모든 쓰기 도구 공통 lib/planInput.js). 카드와 저장이 같은 input을 쓴다.
    const request = ctx.taskRequest || ctx.userMessage || ctx.message;
    const paper = ctx.turnFacts && !ctx.turnFacts.paperAsked && !onBoardPage(ctx.pageContext) ? paperNote(request) : "";
    if (paper) {
      ctx.turnFacts.paperAsked = true;
      return { error: "ON_PAPER", summary: paper, redo: true, redoWith: "write_document", readOnly: true };
    }
    const named = { ...rawData, title: String(rawData.title || "").slice(0, 100) };
    // 종류는 사용자 말이 정한다(lib/activitySpec.js kindSaid): 「퀴즈」라 했으면 퀴즈 정답 계약을 지난다.
    const { kind, note } = kindSaid(named, request);
    // 필수도 사용자 말이 정한다(#1918): 필수라 말하지 않은 문항은 필수로 두지 않는다.
    const data = pointsSaid(requiredSaid({ ...named, ...(kind ? { kind } : {}) }, request), request); // 「각 20점」은 코드가 채운다
    const issue = specIssue(data) || choicesNote(request, data.questions, ctx.turnFacts);
    if (issue) return { error: "INVALID_INPUT", summary: [note, issue].filter(Boolean).join(" "), redo: true };
    const boards = await loadTargets(ctx);
    const picked = pickBoardFor(ctx, "create_activity", boards, data.board);
    if (picked.error) return { error: "NO_BOARD", summary: picked.error };
    // 보드를 묻더라도 문항은 이미 있다: 초안을 답에 먼저 보이고 놓을 보드만 묻는다(lib/activitySpec.js activityDraftText).
    const lead = activityDraftText(data, activityBody(data, ctx));
    if (picked.said) {
      const { ask, summary } = missingBoardAsk(ctx, { phrase: picked.said, candidates: picked.candidates, what: "만들", lead });
      return { error: "NEEDS_BOARD", summary, ...(ask ? { ask } : {}) };
    }
    if (!picked.board) {
      // 보드를 정하지 않았으면 코드가 고르는 카드를 낸다(모델에게 말로 물으라 하면 고리가 멈췄다).
      const choose = chooseBoardAsk(ctx, { candidates: picked.candidates, what: "만들", query: data.board, missed: picked.missed, label: boardLabel, note: (board) => (board.course ? "수업 보드를 새로 만들어요" : ""), lead });
      if (choose) return { error: "NEEDS_BOARD", summary: choose.summary, ask: choose.ask };
      return {
        error: "NEEDS_BOARD",
        summary: boardChoiceNote(picked.candidates, { missed: picked.missed, query: data.board }),
      };
    }
    const twin = await sameTitleOnBoard(ctx, picked.board, data.title);
    // 이어 하는 턴이 앞 카드가 만든 같은 이름 활동을 다시 만들려 하면 그 단계는 이미 된 것이다(#1194 41R: 「같은 이름 활동이 이미」로 멈춤).
    if (twin) return madeByHome(ctx, "create_activity", (input) => input.title === data.title) || { error: "SAME_TITLE", summary: sameTitleNote(twin), redo: true, redoWith: "edit_activity", readOnly: true };
    const body = activityBody(data, ctx);
    // 공개는 모델이 아니라 사용자 말이 정한다: 이 활동에 대한 말이 공개하라고 할 때만(#1485). 카드가 그것을 적는다.
    const publish = asksToPublishNew(wordsAbout(request, data.title, "공개"), ctx);
    // 글은 그대로다. 다른 언어 화면용 조각: 틀 문장만 싣고 문항 수·기간·첫 문항(표에 있다)은 싣지 않아 원문을 펼쳐 볼 수 있게 둔다(null).
    if (ctx.turnFacts) ctx.turnFacts.activityCard = { board: boardLabel(picked.board), publish }; // 활동 스킬이 끝말을 카드와 같게 쓴다(runners/chat/activityDelegate.js)
    const summary = sayParts(courseBoardNote(picked.board) + activityCardSummary({ boardName: boardLabel(picked.board), spec: data, body, publish, at: ctx }) + requiredNote(named, data), [
      picked.board.course && ["say.note.courseBoardCreated", { board: boardLabel(picked.board), n: Number(picked.board.students) || 0 }],
      [publish ? "say.summary.activityCreatePublic" : "say.summary.activityCreateDraft", { board: boardLabel(picked.board), kindSay: `say.word.kind.${data.kind || "general"}`, title: body.title }],
      null,
      [publish ? "say.note.publishVisible" : "say.note.draftOnlyMe"],
    ]);
    // 누를 때는 이름이 아니라 고른 보드로 다시 찾는다(그사이 이름이 바뀌거나 같은 이름이 생겨도 같은 보드).
    const target = `activity:${picked.board._id}|${squash(data.title)}`;
    const card = activityCardTable({ boardName: boardLabel(picked.board), spec: data, body, publish, at: ctx }); // 문항·보기·정답을 카드 표로
    // 초안이 된 까닭은 모델에게만(카드에 싣지 않음).
    return { summary, card, input: { ...data, publish: publish || undefined, board: String(picked.board._id) }, target, ...withFollowUp(draftInsteadNote(data.publish, publish, request), slotQuestionNote(data.slots), explainNote([request, ctx.heard].filter(Boolean).join("\n"))) };
  },
  async commit(ctx, data) {
    const boards = await loadTargets(ctx);
    const picked = pickBoard(boards, data.board);
    if (!picked.board) {
      throw new AlterError("FORBIDDEN", 403, "이 보드에 활동을 만들 권한이 없어졌거나 보드를 찾지 못했습니다.");
    }
    const issue = specIssue(data);
    if (issue) throw new AlterError("INVALID_INPUT", 400, issue);
    let boardId = String(picked.board._id);
    if (picked.board.course) {
      // 수업 화면의 「보드 만들기」와 같은 API. 이미 있으면 그 보드를 돌려준다.
      const makeBoard =
        ctx.deps?.createCourseBoard || (await import("../../../controllers/syllabuses.js")).createAltBoard;
      const made = await callController(makeBoard, {
        user: ctx.user,
        params: { _id: picked.board.course },
        label: "수업 보드 만들기",
        forbidden: "이 수업의 보드를 만들 권한이 없습니다. 수업 담당 교사만 만들 수 있습니다.",
      });
      boardId = String(made?.board?._id || "");
      if (!boardId) throw new AlterError("BOARD_NOT_CREATED", 500, "수업 보드를 만들지 못했습니다. 다시 요청해 주세요.");
    }
    const body = { ...activityBody(data, ctx), board: boardId, ...(data.publish ? { isDraft: false } : {}) };
    if (ctx.seasonId) body.season = String(ctx.seasonId);
    // 활동 컨트롤러는 알림·웹소켓까지 불러와 무겁다. 저장할 때만 불러온다(settingsCatalog와 같다).
    const create = ctx.deps?.createForm || (await import("../../../controllers/altForms.js")).create;
    const saved = await callController(create, {
      user: ctx.user,
      body,
      label: "활동 저장",
      forbidden: "이 보드에 활동을 만들 권한이 없습니다. 보드 관리자나 작성자만 만들 수 있습니다.",
    });
    const formId = String(saved?.form?._id || "");
    const asked = countFormQuestions(body.fields);
    const slotLine = !data.slots ? "" : (await openSlots(ctx, saved?.form, data.slots)) ? ` 예약 자리 ${data.slots.times.length * data.slots.seats}개도 만들었습니다.` : " 예약 자리는 만들지 못했습니다. 활동의 응답 표에서 「조합 생성」으로 자리를 만들어야 신청을 받을 수 있습니다.";
    return {
      summary: `${picked.board.course ? `「${boardLabel(picked.board)}」 수업 보드를 만들고, ` : `「${boardLabel(picked.board)}」 보드에 `}${quoteWith(body.title, "을/를")} ${data.publish ? `만들고 공개했습니다(문항 ${asked}개). 보드 구성원이 응답할 수 있습니다.` : `비공개로 만들었습니다(문항 ${asked}개). 열어서 확인한 뒤 공개하면 보드 구성원에게 보입니다.`}${slotLine}`,
      ...(formId ? { links: [{ kind: "page", title: openTitle(body.title), path: editPath(boardId, formId) }] } : {}),
      ...(formId ? { expect: { id: formId, title: body.title, fieldCount: body.fields.length, ...(data.publish ? { isDraft: false } : {}) } } : {}),
      refresh: "boards",
    };
  },
  // 저장 뒤 다시 읽기(#879): 활동을 id로 다시 읽어 expect와 견준다.
  verify: (ctx, data, done) => verifySavedForm(ctx.academyId, done?.expect),
});

export default createActivity;
