/**
 * 학생(또는 학부모)이 보낸 글을 붙여 넣고 어떻게 할지 묻는 턴에, 그 학생이 듣는 내 수업의 평가 상태를 턴 앞 사실로 준다.
 *
 * 2026-12-12 하루 평가 7번("홍길동03 학생이 이렇게 보냈어 … 다음 주 월요일까지 내도 될까요?"): 모델이 학교 기록 양식
 * (get_student_records)을 읽고 "평가 처리 상황을 알 수 없다"고 했다. 학생의 제출·기한 부탁을 판단하는 근거는 그 학생의
 * 평가가 지금 비어 있는지인데, 어느 도구를 부를지 저가 모델이 매번 맞히지 못한다. 보낸 사람이 첫 줄에 이름으로 나오면
 * 코드가 평가 현황을 읽어 사실 한 줄로 준다(날짜 말의 학교 일정을 턴 앞에 주는 것과 같은 방식).
 */

import { readLine } from "../../core/sayLine.js";
import { logger } from "../../../log/logger.js";
import { conn } from "../../../_database/mongodb/index.js";
import { pastedPart } from "../../core/pastedInstructions.js";
import { loadCourseEvaluations } from "./courseEvaluations.js";
import { notStartedLabels, studentEvaluationState } from "./evaluationGaps.js";

// 첫 줄의 보낸 사람: "홍길동03 학생이", "홍길동05 학부모님이", "홍길동05 어머님께서". 학부모면 그 자녀가 대상 학생이다.
const SENDER_RE = /(?<![가-힣A-Za-z0-9])([가-힣][가-힣A-Za-z0-9]{1,9})\s*(?:학생|학부모님?|어머님|아버님|어머니|아버지)(?:이|가|께서|한테서|에게서|이랑|의)?(?=[\s,.]|$)/;

/** 붙여 넣은 글을 보낸 학생 이름. 첫 줄에 이름이 없거나 붙여 넣은 글이 없으면 "". */
export const pastedSenderName = (message) => {
  const text = String(message || "");
  if (!pastedPart(text).trim()) return "";
  const head = text.split("\n")[0];
  const match = head.match(SENDER_RE);
  if (!match) return "";
  const name = match[1];
  // "우리 학생이", "그 학생이"처럼 이름이 아닌 말은 뺀다.
  return /^(우리|그|이|저|어느|한|두|세|모든|다른|해당)$/.test(name) ? "" : name;
};

/** 턴 앞에 줄 한 줄. */
export const pastedSenderLine = (name, states = []) => {
  if (!name) return "";
  if (!states.length) return `붙여 넣은 글을 보낸 ${name} 학생은 선생님이 맡은 수업 명단에서 찾지 못했습니다(코드로 찾음).`;
  return `붙여 넣은 글을 보낸 ${name} 학생이 듣는 선생님 수업의 평가 상태(코드로 찾음): ${states.join(" / ")}. 학생의 부탁(제출·기한 등)에 무엇을 권할지는 이 상태를 근거로 말하세요.`;
};

/** 생각 과정에 보일 짧은 한 줄. 사용자가 무엇을 확인했는지 보고, 턴 앞 사실이 실제로 붙었는지도 알 수 있게. */
export const pastedSenderStep = (name, states = []) =>
  name ? readLine(`학생 평가 상태 · ${name}: ${states.length ? states.join(" / ") : "내 수업 명단에 없음"}`, "think.senderNone", { name }) : "";

/**
 * @returns {Promise<{ note: string, step: string }>}
 */
export const loadPastedSenderNote = async (ctx, message) => {
  const none = { note: "", step: "" };
  const name = pastedSenderName(message);
  const schoolId = ctx?.school?._id;
  const seasonId = String(ctx?.seasonId || ctx?.season?._id || "");
  if (!name || !ctx?.academyId || !schoolId || !seasonId || !ctx?.user?._id) return none;
  // 연결 없는 학원(테스트·평가)에서는 DB를 부르지 않는다. 시험은 ctx.loadCourseEvaluations로 넣는다.
  if (!ctx.loadCourseEvaluations && !conn[ctx.academyId]) return none;
  try {
    const load = ctx.loadCourseEvaluations || loadCourseEvaluations;
    const base = { academyId: ctx.academyId, schoolId, seasonId, userId: ctx.user._id };
    const [all, found] = await Promise.all([load(base), load({ ...base, student: name })]);
    // 내가 맡은 수업이 없으면(교사가 아님) 아무 말도 하지 않는다.
    if (!all?.courses?.length) return none;
    const states = studentEvaluationState(name, found, notStartedLabels(all.courses));
    return { note: pastedSenderLine(name, states), step: pastedSenderStep(name, states) };
  } catch (err) {
    logger.error(`alter pasted sender: ${err.message}`);
    return none;
  }
};
