/**
 * 평가·학습 자료에서 교사가 하는 일 목록과, 그 일을 Alter가 화면 없이 끝낼 수 있는 길.
 *
 * 사용자 기대(2026-12-11): "평가·학습 자료 요청 시 정확한 위치에 감동할 만한 결과물".
 * 보드·양식 목록(boardFormCapabilities.js)과 같은 규칙으로 센다. 끝까지 하는 길(via)이 없으면
 * 초안을 아무리 잘 써도 그 일은 0점이고, 답 문장을 다듬는 고침으로는 이 수가 오르지 않는다.
 *
 * via: { tool } 그 도구가 일을 끝낸다(쓰기면 확인 카드 → 저장까지). { skill } 초안 스킬이 저장 카드까지 낸다.
 * reach: 끝내지 못하지만 초안·위치·읽기까지 한다(사람이 화면에서 저장).
 * route: 같은 일을 하는 화면의 서버 경로. 도구는 그 경로의 컨트롤러를 같은 사용자로 불러 권한·검사를 같이 쓴다.
 * 보드·양식 목록과 겹치는 일(퀴즈·루브릭·채점)은 그쪽 id를 shared로 적어 두 번 세지 않는다.
 */

export const AREAS = {
  evaluation: "수업 평가",
  record: "학생 기록",
  syllabus: "강의계획서",
  material: "학습 자료",
};

/** @type {Array<{ id: string, area: keyof AREAS, job: string, route: string, via?: { tool?: string, skill?: string }, reach?: string, shared?: string }>} */
export const EVAL_MATERIAL_JOBS = [
  // 수업 평가(Enrollment.evaluation)
  { id: "eval.status", area: "evaluation", job: "수업별·항목별 평가 입력 현황과 빈 학생", route: "GET /enrollments/evaluation", via: { tool: "get_course_evaluations" } },
  { id: "eval.student", area: "evaluation", job: "학생 한 명의 수업별 평가 보기", route: "GET /enrollments/evaluation", via: { tool: "get_course_evaluations" } },
  { id: "eval.draft", area: "evaluation", job: "빈 평가 글(세특·멘토평가) 초안", route: "(AI) evaluation-draft", via: { skill: "evaluation-draft" } },
  { id: "eval.save", area: "evaluation", job: "초안을 그 수업 평가 칸에 저장", route: "PUT /enrollments/:id/evaluation", via: { tool: "save_course_evaluations" } },
  { id: "eval.enter", area: "evaluation", job: "말한 값 바로 넣기(성취도 A, 점수, 한 줄 평가)", route: "PUT /enrollments/:id/evaluation", via: { tool: "save_course_evaluations" } },
  { id: "eval.rewrite", area: "evaluation", job: "이미 쓴 평가 다듬어 다시 쓰기", route: "PUT /enrollments/:id/evaluation", via: { skill: "evaluation-draft" } },
  // 평가 초안 실행기가 그 수업 보드 활동 결과(퀴즈·평가 점수·교사 코멘트·서술 답)를 학생별 근거로 읽고, 저장 카드까지 낸다.
  { id: "eval.fromActivity", area: "evaluation", job: "활동 응답·채점 결과를 평가 근거로 쓰기", route: "GET /alt-sheet-rows + PUT /enrollments/:id/evaluation", via: { skill: "evaluation-draft", evidence: "courseActivity" } },
  // 붙여 넣거나 첨부한 학생 표를 코드가 읽고(lib/pastedTable.js), 저장 도구가 열·줄을 평가 항목·수강생에 맞춰 카드 하나로 낸다.
  { id: "eval.import", area: "evaluation", job: "평가 표(CSV·엑셀 붙여넣기) 한꺼번에 넣기", route: "PUT /enrollments/:id/evaluation", via: { tool: "save_course_evaluations", fact: "pastedTable" } },
  // 학생 기록(School.formArchive)
  { id: "record.read", area: "record", job: "학생 기록 항목 보기", route: "GET /archives", via: { tool: "get_student_records" } },
  { id: "record.draft", area: "record", job: "학생 기록 초안(화면 밖에서도 항목·학생을 찾아)", route: "(AI) archive-draft", via: { skill: "archive-draft" } },
  { id: "record.save", area: "record", job: "학생 기록 칸 저장·여러 줄 기록 덧붙이기", route: "PUT /archives/:id", via: { tool: "save_student_records" } },
  { id: "record.remove", area: "record", job: "학생 기록 줄 지우기·칸 비우기(넣은 기록 되돌리기)", route: "PUT /archives/:id", via: { tool: "remove_student_records" } },
  // 강의계획서(Syllabus)
  { id: "syllabus.read", area: "syllabus", job: "내 수업 시간·강의실·인원 보기", route: "GET /syllabuses", via: { tool: "get_my_courses" } },
  { id: "syllabus.draft", area: "syllabus", job: "강의계획서 항목 초안", route: "(AI) syllabus-draft", via: { skill: "syllabus-draft" } },
  { id: "syllabus.save", area: "syllabus", job: "강의계획서 내용 저장", route: "PUT /syllabuses/:id", via: { tool: "save_syllabus_info" } },
  // 학습 자료
  { id: "material.lessonPlan", area: "material", job: "수업 지도안·계획안 문서", route: "(AI) write_document", via: { tool: "write_document" } },
  { id: "material.place", area: "material", job: "지도안·학습지 글을 그 수업 보드에 올리기(비공개 초안)", route: "POST /posts", via: { tool: "write_post" } },
  { id: "material.worksheet", area: "material", job: "학습지·형성평가를 문항 있는 활동으로", route: "POST /alt-forms", via: { tool: "create_activity" }, shared: "form.create" },
  { id: "material.quiz", area: "material", job: "퀴즈 정답·배점", route: "PUT /alt-forms/:id", via: { tool: "set_grading" }, shared: "form.quiz" },
  { id: "material.rubric", area: "material", job: "수행평가 루브릭", route: "PUT /alt-forms/:id", via: { tool: "set_grading" }, shared: "form.assessment" },
  { id: "material.grade", area: "material", job: "활동 응답 채점(초안)", route: "PUT /alt-sheet-rows/:id/assessment", via: { tool: "grade_responses" }, shared: "review.assess" },
  { id: "material.feedback", area: "material", job: "응답 읽고 오개념·피드백 정리", route: "GET /alt-sheet-rows", via: { tool: "read_form_responses" }, shared: "response.read" },
  // 이어 쓰는 수업 자료 요청이면 코드가 그 수업의 진도(계획서·수업 보드 최근 활동·글·수업 기록)를 턴 앞 사실로 준다(tools/lib/courseProgress.js).
  { id: "material.progress", area: "material", job: "지난 수업 기록·진도에 맞춘 자료", route: "GET /syllabuses, /alt-forms, /posts, /enrollments", via: { tool: "write_document", fact: "courseProgress" } },
];

/**
 * 끝까지 하는 길이 실제로 있는지 확인하고 영역별로 센다. 없는 도구·스킬을 적어 두면 숫자가 부풀므로 그 줄은 error로 돌려준다.
 * 초안 스킬은 저장 카드까지 낼 때만(saves) 끝까지로 센다. 미리보기만 남기는 스킬은 reach다.
 * @param {{ hasTool: (name: string) => boolean, skillSaves: (id: string) => boolean, skillReads?: (id: string, kind: string) => boolean, hasFact?: (id: string) => boolean }} probe
 */
export const evalMaterialCoverage = ({ hasTool, skillSaves, skillReads, hasFact }, jobs = EVAL_MATERIAL_JOBS) => {
  const errors = [];
  const rows = jobs.map((job) => {
    const via = job.via || null;
    let done = false;
    if (via?.tool) done = hasTool(via.tool) || (errors.push(`${job.id}: 도구 ${via.tool} 없음`), false);
    if (via?.skill) done = skillSaves(via.skill) || (errors.push(`${job.id}: 스킬 ${via.skill}이 저장 카드를 내지 않음`), false);
    if (done && via?.fact && !(hasFact?.(via.fact))) {
      errors.push(`${job.id}: 턴 앞 사실 ${via.fact} 없음`);
      done = false;
    }
    if (done && via?.evidence && !(skillReads?.(via.skill, via.evidence))) {
      errors.push(`${job.id}: 스킬 ${via.skill} — ${via.evidence} 근거를 읽지 않음`);
      done = false;
    }
    return { ...job, done, reached: done || Boolean(job.reach) };
  });
  const byArea = Object.keys(AREAS).map((area) => {
    const mine = rows.filter((r) => r.area === area);
    return { area, label: AREAS[area], total: mine.length, done: mine.filter((r) => r.done).length, missing: mine.filter((r) => !r.done).map((r) => r.id) };
  });
  const done = rows.filter((r) => r.done).length;
  return { total: rows.length, done, rate: rows.length ? done / rows.length : 0, byArea, errors };
};
