/**
 * 턴 시작 전에 미리 읽어 두는 자료(#875). 서로 기대지 않으므로 한꺼번에 읽는다.
 * 호출자가 값을 넘기면 그 값을 쓴다(평가·테스트). 진행 문구(step)는 예전 순서대로 돌려준다.
 */
import { say } from "../core/say.js";
import { joinSchoolNote, loadMemoryCounts, loadMemoryNote, loadSchoolNote } from "../tools/lib/memoryNote.js";
import { memoryStoresNote } from "../tools/lib/memoryStores.js";
import { loadDateEventsNote } from "../tools/lib/dateEvents.js";
import { loadPastedSenderNote } from "../tools/lib/pastedSender.js";
import { loadCourseProgressNote } from "../tools/lib/courseProgress.js";
import { priorDocFromHistory } from "../core/draftEdit.js";
import { carriedImagesApply } from "../core/turnImages.js";
import { loadBoardAddressSeed } from "../tools/lib/namedBoards.js";
import { loadFilingSeed } from "../tools/lib/filingSeed.js";
import { loadMyAiUsageNote } from "../tools/lib/myAiUsage.js";
import { loadOtherSchoolNote } from "../tools/lib/otherSchool.js";
import { loadMoveBoards } from "../tools/lib/moveBoards.js";
import { loadNoticeFacts } from "../tools/lib/noticeFacts.js";
import { loadScreenNote } from "./screenPreread.js";
import { loadToolPrereadParts } from "./toolPrereads.js";

const EMPTY_PROGRESS = { note: "", step: "", records: [] };

/**
 * @returns {Promise<{ memory: string, schoolContext: boolean, dateEventsNote: string, sender: { note: string, step: string },
 *   progress: { note: string, step: string, records: unknown[] }, turnImages: unknown[], steps: string[],
 *   seed: { links: object[], facts: string[], note: string } | null, aiUsageNote: string, otherSchoolNote: string, moveBoardsNote: string, screenNote: string, toolNotes: string, toolData: string }>}
 */
export const preloadTurn = async ({ ctx, input, student = false, tools, toolCtx = ctx }) => {
  const now = input.now instanceof Date ? input.now : new Date();
  const [own, schoolNote, dateEventsNote, sender, progress, images, found, counts, aiUsageNote, otherSchoolNote, move, screenNote, toolParts, notice] = await Promise.all([
    // 본인 기억. 호출자가 넘기면 그 값을 쓰고, 아니면 로그인 사용자의 기억을 읽는다.
    typeof input.memory === "string" ? input.memory : loadMemoryNote(ctx),
    // 학교 맥락(#878). 기억을 넘긴 호출자(평가·테스트)는 학교 맥락도 넘긴 값만 쓴다.
    typeof input.schoolNote === "string" ? input.schoolNote : typeof input.memory === "string" ? "" : loadSchoolNote(ctx),
    // 요청에 날짜가 나오면 그날 학교 행사를 미리 찾아 둔다(시험 기간과 겹치는 체험학습 같은 판단의 바탕).
    typeof input.dateEventsNote === "string" ? input.dateEventsNote : loadDateEventsNote(ctx, input.message, now),
    // 학생·학부모가 보낸 글을 붙여 넣었으면 그 학생이 듣는 내 수업의 평가 상태를 미리 읽어 둔다.
    typeof input.senderNote === "string" ? { note: input.senderNote, step: "" } : loadPastedSenderNote(ctx, input.message),
    // 다음 차시 자료를 이어 쓰라는 말이면 그 수업의 진도를 미리 읽어 둔다.
    typeof input.courseProgressNote === "string"
      ? { note: input.courseProgressNote, step: "", records: [] }
      : student
        ? EMPTY_PROGRESS
        : loadCourseProgressNote(ctx, input.message),
    // 화면 쪽이 사진 읽기를 약속으로 넘긴다(services/alterAgent.js). 실패하면 사진 없이 돈다.
    Promise.resolve(input.images || []).catch(() => []),
    // 보드 주소를 물으면 말한 보드의 주소를 미리 찾아 둔다(#1189). 호출자가 넘기면(평가·테스트) 그 값을 쓴다.
    // 화면 밖 신청서·기안이면 낼 양식을 찾아 둔다(tools/lib/filingSeed.js). 실패하면 모델이 find_my_form으로 찾는다.
    input.boardAddressSeed !== undefined
      ? input.boardAddressSeed
      : student
        ? null
        : loadBoardAddressSeed(ctx, input.message).then((board) => board || loadFilingSeed({ ctx: toolCtx, message: input.message, history: input.history, tools }).catch(() => null)),
    // 두 기억 저장소 개수(#1357 #1361). 기억을 넘긴 호출자(평가·테스트)는 넘긴 값만 쓴다.
    typeof input.memory === "string" ? null : loadMemoryCounts(ctx),
    // 오늘 내 Alt 사용량·한도를 물으면 화면 상태와 같은 값을 미리 읽는다(#1380).
    typeof input.aiUsageNote === "string" ? input.aiUsageNote : loadMyAiUsageNote(ctx, input.message),
    // 요청에 다른 학교 이름이 나오면 범위를 밝힌다(#1381). 학원의 학교 목록을 읽는다.
    typeof input.otherSchoolNote === "string" ? input.otherSchoolNote : loadOtherSchoolNote(ctx, input.message),
    // 보드 화면에서 글 옮기기를 물으면 옮길 수 있는 보드를 미리 센다(#1261: 후보만 물으면 쓰기 도구를 안 불러 지금 보드를 댐).
    typeof input.moveBoardsNote === "string" ? { note: input.moveBoardsNote, mustSay: [] } : student ? { note: "", mustSay: [] } : loadMoveBoards(ctx, input.message),
    // 화면이 보낸 데이터(agent/screenPreread.js). 실으면 tools에서 화면 읽기 도구를 뺀다.
    loadScreenNote({ ctx, message: input.message, tools }),
    // 실린 도구가 선언한 턴 앞 자료(agent/toolPrereads.js). 학생 턴에는 쓰기 도구가 없다.
    // toolCtx는 도구가 받는 문맥(turnFacts 포함): 미리 읽기가 그 턴에 쓸 갈래를 바로 열 수 있다(turnFacts.openWork).
    student ? { facts: "", data: "" } : loadToolPrereadParts({ ctx: { ...toolCtx, priorDoc: priorDocFromHistory(input.history, input.message) }, message: input.message, tools }),
    // 알림의 제안을 눌러 시작한 턴: 누른 글·일정을 미리 읽는다(tools/lib/noticeFacts.js).
    student ? { facts: "", data: "" } : loadNoticeFacts(toolCtx, now),
  ]);
  // 앞 말의 사진은 이번 말이 지금 화면을 물으면 싣지 않는다(#812: 사진을 화면으로 삼아 답함).
  const turnImages = (images || []).filter((one) => !one?.carried || carriedImagesApply(input.message));
  const steps = [sender.step, progress.step, turnImages.length ? say("think.photos", { n: turnImages.length }).text : ""].filter(
    Boolean
  );
  // 개수를 읽었으면 두 저장소를 이름·개수와 함께 늘 싣는다(비어도 0개). 못 읽었으면 예전처럼 있는 것만.
  const memory = counts ? memoryStoresNote({ own, school: schoolNote, ...counts }) : joinSchoolNote(own, schoolNote);
  // 미리 센 옮길 보드 수도 답이 지킬 사실이다(#1261 30라운드). 보드 주소 사실과 함께 seed.mustSay로 넘긴다(core/counts).
  const seed = move.mustSay?.length ? { links: [], note: "", ...(found || {}), mustSay: [...(found?.mustSay || []), ...move.mustSay] } : found || null;
  return { memory, schoolContext: Boolean(schoolNote), dateEventsNote, sender, progress, turnImages, steps, seed, aiUsageNote, otherSchoolNote, moveBoardsNote: move.note, screenNote, toolNotes: [notice.facts, toolParts.facts].filter(Boolean).join("\n\n"), toolData: [notice.data, toolParts.data, found?.data].filter(Boolean).join("\n\n") };
};
