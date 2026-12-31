/**
 * 수업 평가 초안(evaluation-draft)을 평가 화면 밖에서도 만들 수 있게, 화면이 넘기던 문맥을 서버가 만든다.
 *
 * 예전에는 평가 탭을 연 채로만 초안을 만들 수 있었다. 평가 CSV·양식·수업 id를 화면이 넘겼기 때문이다.
 * 2026-12-11 하루 평가에서 "2학년 과학 세특 비어 있는 학생 초안 만들어 줘"가 화면이 없다며 거절되고,
 * 엉뚱한 길(보드 → 활동 → 채점)을 안내했다. Alter의 일은 그 일이 있어야 할 곳을 스스로 찾는 것이므로,
 * 요청 문장과 내 수업 목록에서 수업과 항목을 고르고 평가 화면과 같은 기준으로 문맥을 채운다.
 * 결과는 초안이고, 저장은 초안 뒤의 확인 카드(save_course_evaluations)를 교사가 눌러야 한다.
 */

import { Enrollment, Registration, Season, Syllabus } from "../../../models/index.js";
import { quoteWith } from "../../core/particle.js";
import { readsSchoolCourses } from "./courseReach.js";
import { placeStop } from "./draftPlace.js";
import { buildEvaluationCsv, isEmptyEval } from "../../../utils/evaluationCsv.js";
import {
  isStudentViewField,
  isTeacherEditableField,
  isTeacherTextField,
  resolveFormEvaluation,
} from "../../../utils/evaluationForm.js";

const COURSE_SCAN = 200;
const STUDENT_SCAN = 500;
// 평가는 암호화 필드다. 암호문(_ct)과 인증값(_ac)을 같이 골라 읽어야 풀린다.
const ENROLLMENT_FIELDS = "studentId studentName studentGrade +evaluation _ct _ac";

const squash = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();
const tokensOf = (title) =>
  String(title || "")
    .split(/[^0-9A-Za-z가-힣]+/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);

/**
 * 요청 문장에서 수업을 고른다. 수업 이름의 낱말이 모두 문장에 있으면 후보이고,
 * 더 긴 이름(더 구체적인 수업)을 고른다. 같은 길이로 둘 이상이면 모호하다.
 * explicit(모델이 넘긴 수업 이름)이 있으면 그것으로만 고른다.
 * @returns {{ course?: object, ambiguous?: object[], none?: boolean }}
 */
export const matchCourse = (courses = [], text = "", explicit = "") => {
  const list = courses.filter((row) => row?.classTitle);
  if (!list.length) return { none: true };
  const named = squash(explicit);
  if (named) {
    const exact = list.filter((row) => squash(row.classTitle) === named);
    if (exact.length === 1) return { course: exact[0] };
    const hits = (exact.length ? exact : list).filter((row) => {
      const title = squash(row.classTitle);
      return title.includes(named) || tokensOf(row.classTitle).every((token) => named.includes(token));
    });
    if (hits.length === 1) return { course: hits[0] };
    return hits.length ? { ambiguous: hits } : { none: true };
  }
  const said = squash(text);
  let best = [];
  let bestScore = 0;
  for (const row of list) {
    const tokens = tokensOf(row.classTitle);
    if (!tokens.length || !tokens.every((token) => said.includes(token))) continue;
    const score = tokens.join("").length;
    if (score > bestScore) {
      best = [row];
      bestScore = score;
    } else if (score === bestScore) best.push(row);
  }
  if (best.length === 1) return { course: best[0] };
  if (best.length > 1) return { ambiguous: best };
  if (list.length === 1) return { course: list[0] };
  // 이름의 일부만 말했으면("과학" → "과학 A"·"과학 B") 그 낱말이 든 수업이 하나일 때만 고르고, 여럿이면 묻는다.
  // 「수업」·「평가」처럼 아무 말에나 드는 낱말로는 고르지 않는다(「맡은 수업들의 평가」가 이름에 그 낱말이 든 두 수업으로 좁혀졌다).
  const partial = list.filter((row) => tokensOf(row.classTitle).some((token) => token.length >= 2 && !GENERIC.has(token) && said.includes(token)));
  if (partial.length === 1) return { course: partial[0] };
  return partial.length ? { ambiguous: partial } : { none: true };
};

/**
 * 쓸 수업을 고른다. 내 수업을 먼저 보고, 말한 이름이 내 수업에 없으면 학교 관리자는 학교 전체에서 찾는다(lib/courseReach.js와 같은 규칙,
 * 저장 권한은 services/evaluationAccess.js). 관리자가 평가 화면에서 쓸 수 있는 「2학년 과학」을 Alter는 담당이 아니라며 못 찾았다(#708).
 * 내 수업이 하나뿐이라 고른 것(이름이 맞지 않음)보다 학교에서 이름이 맞는 수업이 먼저다.
 * @param {{ own: object[], loadSchool?: (() => Promise<object[]>)|null, text?: string, explicit?: string }} args loadSchool은 학교 관리자일 때만 준다
 */
export const pickCourseInReach = async ({ own, loadSchool = null, text = "", explicit = "" }) => {
  const mine = matchCourse(own, text, explicit);
  const said = squash(`${text} ${explicit}`);
  const named = (row) => tokensOf(row?.classTitle).length > 0 && tokensOf(row.classTitle).every((token) => said.includes(token));
  if (!loadSchool || named(mine.course) || (mine.ambiguous || []).some(named)) return mine;
  const wide = matchCourse(await loadSchool(), text, explicit);
  if (named(wide.course) || (wide.ambiguous || []).some(named)) return wide;
  return own.length && !mine.none ? mine : wide;
};

/**
 * 이번 말로는 여럿이 맞지만(「과학 세특」) 앞에서 그 가운데 하나를 이름으로 말했으면 그 수업이다. 가까운 말부터 본다.
 * 「2학년 과학」을 이야기하던 끝에 「비어 있는 애들 과학 세특 써 줘」라고 하면 어느 수업인지 되묻거나 에이전트가 처음부터 찾았다(2026-12-31).
 */
export const namedEarlier = (picked, earlier = []) => {
  if (!picked?.ambiguous) return picked;
  for (const said of [...earlier].reverse()) {
    const hits = picked.ambiguous.filter((row) => squash(said).includes(squash(row.classTitle)));
    if (hits.length) return hits.length === 1 ? { course: hits[0] } : picked;
  }
  return picked;
};

// 항목을 고를 때 낱말로 치지 않는 말. "평가 초안"의 "평가"가 "평가의견"만 고르게 하면 안 된다.
const GENERIC = new Set(["평가", "초안", "학생", "수업", "항목", "작성", "내용", "전체", "모두", "빈칸"]);
const CONNECTORS = new Set(["및", "과", "와", "의", "등"]);

/** "세부 능력 및 특기 사항" → ["세", "능", "특", "사"] */
const initials = (label) =>
  String(label || "")
    .split(/\s+/)
    .filter((word) => word && !CONNECTORS.has(word))
    .map((word) => word[0]);

/** 줄임말(세특, 행특)이 항목 낱말 첫 글자를 앞에서부터 차례로 따른 것인지. */
const isAbbreviation = (token, label) => {
  const heads = initials(label);
  if (heads.length < 2 || token.length < 2 || token[0] !== heads[0]) return false;
  let at = 0;
  for (const ch of token) {
    at = heads.indexOf(ch, at);
    if (at < 0) return false;
    at += 1;
  }
  return true;
};

/**
 * 요청 문장이 가리키는 작성 항목. 항목 이름이 그대로 있거나, 줄임말(세특 → 세부 능력 및 특기 사항),
 * 항목 이름의 앞부분(멘토 → 멘토평가)이면 고른다. 아무것도 없으면 []이고 실행기가 교사 입력 항목 전체를 쓴다.
 */
export const pickTargetLabels = (labels = [], text = "") => {
  const said = squash(text);
  const words = String(text || "")
    .split(/[^가-힣A-Za-z0-9]+/)
    .map((word) => word.replace(/(을|를|이|가|은|는|에|의|도|만|란|이란)$/, ""))
    .filter((word) => word.length >= 2 && !GENERIC.has(word));
  return labels.filter((label) => {
    const whole = squash(label);
    if (whole.length >= 2 && said.includes(whole)) return true;
    return words.some((word) => isAbbreviation(word, label) || (word.length >= 2 && whole.startsWith(word.toLowerCase())));
  });
};

/**
 * 부탁한 항목이 모두 쓰여 있으면 그 항목들, 빈 칸이 있으면 []. 어느 항목인지 말하지 않았거나 이 양식에 없는 이름이면 교사 입력 항목 전체로 본다.
 * 없는 이름(「멘토평가」)이면 견줄 항목이 없어 「17명 모두 이미 작성됨」이라고 거짓으로 답했다(2026-12-30 피클 107묶음).
 */
export const fullyWritten = (rows, named, teacherLabels) => {
  const labels = named.length ? named : teacherLabels;
  return rows.every((row) => labels.every((label) => !isEmptyEval(row.evaluation[label]))) ? labels : [];
};

/** 덮어쓰기를 분명히 말했을 때만 이미 쓴 칸도 다시 쓴다. */
export const wantsRewrite = (text = "") => /(다시\s*써|새로\s*써|덮어|고쳐\s*써|전부\s*다시|모두\s*다시)/.test(String(text));

/** 평가를 쓰는 사람. 측정은 맡은 수업이 없는 관리자를 가상으로 넣는다(eval/live/worlds/index.js bareManager). */
export const evaluationMentor = (ctx) => ctx.deps?.evaluationMentor || ctx.user?._id;

const SHOWN_COURSES = 12;
/** 맡은 수업이 없는 학교 관리자에게 줄 말: 할 수 있다는 것과 고를 수업들(#708). */
export const schoolCoursesText = (names) =>
  `사용자가 교사로 맡은 수업은 없지만 학교 관리자라, 이 학교 모든 수업의 평가를 보고 초안을 만들어 저장할 수 있습니다. 맡은 수업이 없어 못 한다고 답하지 마세요. 이번 학기 수업: ${names.slice(0, SHOWN_COURSES).join(", ")}${names.length > SHOWN_COURSES ? ` 외 ${names.length - SHOWN_COURSES}개` : ""}. 어느 수업인지 이 이름들로 물어보세요.`;

/** 이번 학기·이 학교의 수업 이름을 읽는 함수. 조건이 없으면 학교 전체다. */
export const coursesReader = ({ academyId, schoolId, seasonId }) => (own = {}) =>
  Syllabus(academyId)
    .find({ season: seasonId, school: schoolId, ...own })
    .select("classTitle")
    .sort({ classTitle: 1, _id: 1 })
    .limit(COURSE_SCAN)
    .lean();

/**
 * 화면이 넘기던 평가 문맥을 서버에서 만든다.
 * @returns {Promise<{ pageContext?: object, summary?: string }>}
 */
export const loadEvaluationDraftContext = async ({ academyId, schoolId, seasonId, userId, text = "", course = "", schoolWide = false, earlier = [] }) => {
  const read = coursesReader({ academyId, schoolId, seasonId });
  const courses = await read({ "teachers._id": userId });
  const picked = namedEarlier(await pickCourseInReach({ own: courses, loadSchool: schoolWide ? () => read() : null, text, explicit: course }), earlier);
  if (picked.none) {
    const school = schoolWide && !courses.length ? await read() : [];
    if (school.length) return { summary: schoolCoursesText(school.map((row) => row.classTitle)), names: school.map((row) => row.classTitle) };
    return {
      summary: courses.length
        ? `어느 수업의 평가인지 찾지 못했습니다. 내 수업: ${courses
            .slice(0, 8)
            .map((row) => row.classTitle)
            .join(", ")}. 어느 수업인지 물어보세요.`
        : "이번 학기에 내가 멘토인 수업이 없어 평가 초안을 만들 수 없습니다.",
      names: courses.map((row) => row.classTitle),
    };
  }
  if (picked.ambiguous) {
    return {
      summary: `이름이 맞는 수업이 여럿입니다: ${picked.ambiguous
        .slice(0, 8)
        .map((row) => row.classTitle)
        .join(", ")}. 어느 수업인지 물어보세요.`,
      names: picked.ambiguous.map((row) => row.classTitle),
    };
  }
  const syllabus = picked.course;
  const [season, registration] = await Promise.all([
    Season(academyId).findById(seasonId).select("formEvaluation").lean(),
    Registration(academyId).findOne({ season: seasonId, user: userId }).select("formEvaluation").lean(),
  ]);
  const form = resolveFormEvaluation(registration?.formEvaluation, season?.formEvaluation) || [];
  const teacherLabels = form.filter((item) => isTeacherTextField(item)).map((item) => item.label);
  const downloadLabels = form
    .filter((item) => item.type !== "file" && (isTeacherEditableField(item) || isStudentViewField(item)))
    .map((item) => item.label);
  if (!teacherLabels.length) {
    return { summary: `「${syllabus.classTitle}」 평가 양식에 교사가 쓰는 항목이 없어 초안을 만들 수 없습니다.` };
  }
  const docs = await Enrollment(academyId)
    .find({ syllabus: syllabus._id })
    .select(ENROLLMENT_FIELDS)
    .sort({ studentName: 1, _id: 1 })
    .limit(STUDENT_SCAN);
  if (!docs.length) return { summary: `「${syllabus.classTitle}」에 수강생이 없어 평가 초안을 만들 수 없습니다.` };
  const rows = docs.map((doc) => ({
    studentId: String(doc.studentId ?? "").trim(),
    studentName: doc.studentName,
    studentGrade: doc.studentGrade,
    evaluation: doc.evaluation && typeof doc.evaluation === "object" ? doc.evaluation : {},
  }));
  const targetLabels = pickTargetLabels(teacherLabels, text);
  // 다 쓴 칸을 부탁받으면 어느 수업인지도, 다음에 무엇을 말하면 되는지도 없이 「빈 칸이 있는 학생이 없습니다」로 끝났다(ev-other-course).
  const written = wantsRewrite(text) ? [] : fullyWritten(rows, targetLabels, teacherLabels);
  if (written.length) {
    const cells = written.join(", ");
    const tell = `「${syllabus.classTitle}」 수강생 ${rows.length}명의 평가(${cells})는 이미 모두 쓰여 있어 바꾸지 않았습니다. 새로 쓰려면 「${syllabus.classTitle} ${cells} 다시 써 줘」라고 말해 주세요. 초안을 먼저 보여 드리고, 저장은 확인하신 뒤에만 합니다.`;
    return { summary: tell, tell };
  }
  return {
    pageContext: {
      pageType: "evaluation",
      syllabusId: String(syllabus._id),
      classTitle: syllabus.classTitle,
      formEvaluation: form,
      csv: buildEvaluationCsv(rows, downloadLabels),
      targetLabels,
      contextLabels: downloadLabels.filter((label) => !targetLabels.includes(label)),
      fillEmptyOnly: !wantsRewrite(text),
      fromServer: true,
    },
  };
};

/**
 * dispatch 문맥 단계(registerDispatchContext)로 쓰는 함수. 평가 탭이 열려 있으면 화면 문맥을 그대로 쓰고,
 * 아니면 요청 문장과 내 수업 목록으로 수업 평가 문맥을 만든다. 규칙 분기·use_skill·확인 카드가 같은 길을 탄다.
 */
export const resolveEvaluationDraftContext = async ({ ctx = {}, request = "", hints = {} } = {}, load = loadEvaluationDraftContext) => {
  if (ctx.pageContext?.pageType === "evaluation" && ctx.pageContext?.csv) return null;
  const user = String(ctx.userMessage ?? ctx.message ?? "").trim();
  const asked = String(request || "").trim();
  const text = asked && !user.includes(asked) ? `${user} ${asked}` : user || asked;
  const loaded = await load({
    academyId: ctx.academyId,
    schoolId: ctx.school?._id,
    seasonId: String(ctx.seasonId || ctx.season?._id || ""),
    userId: evaluationMentor(ctx),
    text,
    course: hints.course || "",
    earlier: ctx.priorAsks || [],
    schoolWide: readsSchoolCourses(ctx.user, ctx.school?._id),
  });
  if (!loaded?.pageContext) return placeStop(loaded, { ctx, text, question: "read.ask.placeEvaluation", otherwise: "어느 수업의 평가인지 찾지 못했습니다. 어느 수업인지 물어보세요." });
  const title = loaded.pageContext.classTitle;
  return {
    ctx: { ...ctx, pageContext: { ...(ctx.pageContext || {}), ...loaded.pageContext } },
    // 저장 안내는 dispatch 저장 단계(evaluationDraftSave)가 붙인다. 여기서는 어느 수업을 골랐는지만.
    note: ` 수업은 ${quoteWith(title, "으로/로")} 골랐습니다.`,
  };
};
