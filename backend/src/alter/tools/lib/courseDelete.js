/**
 * manage_course 「delete」: 수업 지우기(#1159 42R: 도구가 없어 화면에서 지우라고만 했다).
 * 저장은 수업 화면 「삭제」와 같은 controllers/syllabuses.remove를 같은 사용자로 부른다.
 * 화면은 멘토·관리자가 지우면 수강 신청과 평가까지 함께 지우지만, Alter는 수강생이 없는 수업만 카드로 지운다
 * (카드 한 번에 학생 기록이 사라지지 않게). 수강생이 있으면 까닭과 화면 위치를 준다.
 */
import { createHash } from "crypto";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { callController } from "./controllerCall.js";
import { say, sayDone } from "../../core/say.js";
import { peopleValue } from "./courseCard.js";
import { sayField } from "../../core/say.js";

const idText = (value) => String(value?._id ?? value ?? "");
const countOf = (syllabus) => Number(syllabus?.count) || 0;
export const deletePin = (syllabus) => createHash("sha1").update(JSON.stringify([idText(syllabus), "delete", countOf(syllabus)])).digest("hex").slice(0, 12);
const ON_SCREEN = "수업 화면(수업 > 개설 수업 또는 담당 수업에서 그 수업 열기)의 「삭제」";

/**
 * 수강생이 있을 때 이 사람이 화면에서 지울 수 있는지(controllers/syllabuses.remove 규칙): 멘토(담당 교사)나 학교 관리자는
 * 화면 「삭제」로 지울 수 있고, 멘토가 아닌 개설자는 화면에서도 못 지운다. 두 경우를 한 문장에 묶으니 모델이
 * 「담당 교사가 아니거나 수강생이 있어」로 섞어 답했다(#1159 47R).
 */
const screenDeleteNote = (target, syllabus, userId) => {
  const mentor = (syllabus?.teachers || []).some((one) => idText(one) === idText(userId));
  if (mentor || target.manager) return `${mentor ? "담당 교사" : "학교 관리자"}라서 ${ON_SCREEN} 버튼으로는 지울 수 있습니다(수강 신청과 평가가 함께 사라짐).`;
  return "멘토(담당 교사)가 아닌 개설자라 수강생이 있으면 화면에서도 지울 수 없습니다. 담당 교사나 학교 관리자가 지웁니다.";
};

/** @param {{ canEditSyllabus: boolean, manager?: boolean }} target @param {object|null} syllabus 그 수업의 지금 값 */
export const planCourseDelete = (target, syllabus, userId = "") => {
  if (!target.canEditSyllabus) return { error: "이번 학기 강의계획서(수업 정보) 권한이 없어 수업을 지울 수 없습니다. 권한은 학교 관리자가 정합니다." };
  if (!syllabus) return { error: "그 수업을 찾지 못했습니다." };
  const count = countOf(syllabus);
  if (count > 0) {
    return {
      error: `${quoteWith(syllabus.classTitle, "은/는")} 수강생이 ${count}명 있어 Alter가 카드로 지우지 않습니다(카드 한 번에 학생 기록이 사라지지 않게). ${screenDeleteNote(target, syllabus, userId)} 까닭은 수강생 수 하나이니 이 수와 함께 그대로 알리세요.`,
    };
  }
  return {
    summary: say("say.summary.courseDelete", { course: syllabus.classTitle }).text,
    input: { course: idText(syllabus), action: "delete" },
    pin: deletePin(syllabus),
    // 수업 보드는 남고 연결만 풀린다는 것을 지우기 전에 알린다(#2755, services/syllabusDelete.js).
    card: { fields: [{ label: "지울 수업", value: syllabus.classTitle }, sayField("수강생", peopleValue(0))], note: [say("say.note.courseDeleted").text, ...(syllabus.altBoard ? [say("say.note.courseBoardKept").text] : [])].join(" ") },
  };
};

/** 카드를 누른 뒤: 그사이 수강생이 생겼으면 지우지 않는다. */
export const commitCourseDelete = async (ctx, syllabus, pin, api) => {
  if (countOf(syllabus) > 0 || (pin && deletePin(syllabus) !== pin)) {
    throw new AlterError("CHANGED_SINCE_CARD", 409, `카드를 만든 뒤 수강생이 생겨 지우지 않았습니다. 지우려면 ${ON_SCREEN} 버튼을 씁니다.`);
  }
  await callController(api.remove, {
    user: ctx.user,
    params: { _id: idText(syllabus) },
    label: "수업 지우기",
    forbidden: "이 수업을 지울 권한이 없습니다. 개설자나 멘토, 학교 관리자만 지울 수 있습니다.",
  });
  return { summary: sayDone(`「${syllabus.classTitle}」 수업을 지웠습니다.`, "say.done.courseDeleted", { course: syllabus.classTitle }), refresh: "syllabus", expect: { syllabus: idText(syllabus), deleted: true } };
};
