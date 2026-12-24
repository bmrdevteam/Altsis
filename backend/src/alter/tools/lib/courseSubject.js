/**
 * 수업 교과목 바꾸기(manage_course action subject). 학기 교과목 목록의 한 줄만 쓰고 지어내지 않는다(lib/seasonLists.js).
 * 2026-12-19 피클 #2150: 교과목을 바꾸라는 말에 닿는 일이 없어 수업 이름을 「과학」으로 바꾸는 카드가 나왔다.
 * 저장은 수업 수정 화면과 같은 updateV2이며 나머지 칸은 지금 값 그대로다(manageCourse.tool.js).
 */
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { subjectOnList } from "./seasonLists.js";
import { sayAs, sayField, sayWord, wordIfEmpty } from "../../core/say.js";
import { courseField } from "./courseCard.js";

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/** 그 학기 교과목 목록(학교 관리 > 학기 > 「교과목」 탭). 시험에서는 ctx.deps.loadSeasonSubjects. */
const loadSeasonSubjects = async (ctx, seasonId) => {
  if (ctx.deps?.loadSeasonSubjects) return ctx.deps.loadSeasonSubjects(seasonId);
  const { Season } = await import("../../../models/index.js");
  return Season(ctx.academyId).findById(seasonId).select("subjects").lean();
};

/** 수업에 적힌 교과목을 「교과 / 과목」 글로. */
export const subjectText = (subject) => (Array.isArray(subject) ? subject.filter(Boolean).join(" / ") : String(subject || ""));

/** 교과목 바꾸기 카드. pinOf는 manage_course의 카드 고정값 함수. */
export const planSubject = async (ctx, syllabus, said, pinOf) => {
  if (!said) return { error: "새 교과목(subject)을 사용자에게 물으세요." };
  const found = subjectOnList(await loadSeasonSubjects(ctx, idText(syllabus.season)), said);
  if (found.error) return { error: found.error };
  const next = found.row.join(" / ");
  const before = subjectText(syllabus.subject);
  if (squash(next) === squash(before)) return { error: `「${syllabus.classTitle}」의 교과목은 이미 ${next}입니다.` };
  return {
    summary: sayAs(`「${syllabus.classTitle}」의 교과목을 ${before || "없음"} → ${next}${particle(next, "으로/로")} 바꿉니다. 수업 이름은 그대로입니다.`, "say.summary.courseSubject", { course: syllabus.classTitle, ...wordIfEmpty({ before }, "say.word.none"), after: next }).text,
    input: { course: idText(syllabus), action: "subject", subject: next },
    pin: pinOf([idText(syllabus), "subject", String(syllabus.subject || "")]),
    card: { fields: [courseField(syllabus), sayField("교과목", next, before || sayWord("say.word.none"))] },
  };
};

/** 저장할 교과목 줄(카드를 누른 때 목록을 다시 본다). 목록에서 빠졌으면 저장하지 않는다. */
export const subjectRow = async (ctx, syllabus, said) => {
  const found = subjectOnList(await loadSeasonSubjects(ctx, idText(syllabus.season)), said);
  if (found.error) throw new AlterError("SUBJECT_NOT_ON_LIST", 409, found.error);
  return found.row;
};
