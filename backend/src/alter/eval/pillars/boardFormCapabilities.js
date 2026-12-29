/**
 * 보드·양식에서 사용자가 하는 일 목록과, 그 일을 Alter가 화면 없이 끝낼 수 있는 길.
 *
 * 2026-12-12 사용자: "보드와 양식은 에이전트 만으로 모든 것을 할 수 있는 수준이어야해요".
 * 평가 시나리오보다 먼저 "닿는가"를 센다. 닿지 않는 일은 모델이 아무리 잘해도 0점이고,
 * 답 문장을 다듬는 고침으로는 이 수가 오르지 않는다(도구·설정이 실제로 있어야 센다).
 *
 * via는 그 일을 끝까지 하는 길이다. 위치만 알려 주는 것(findMyForm 등)은 끝까지가 아니라 reach로 적는다.
 *  - { tool }: 그 도구가 일을 끝낸다(쓰기면 확인 카드 → 저장까지).
 *  - { setting }: change_setting의 설정 id로 끝낸다.
 *  - reach: 끝내지는 못하지만 찾거나 읽어 준다.
 * route는 같은 일을 하는 화면의 서버 경로다. 도구를 만들 때 이 경로의 서비스·권한 검사를 그대로 쓴다.
 */

export const AREAS = {
  board: "보드",
  post: "게시글·댓글",
  form: "양식·활동 만들기",
  formSetting: "활동 설정",
  response: "응답·제출",
  review: "검토·결재·평가",
  app: "앱 기록",
  adminForm: "관리자 양식",
  adminSetup: "학기 준비(관리자 설정)",
};

/** @type {Array<{ id: string, area: keyof AREAS, job: string, route: string, via?: { tool?: string, setting?: string }, reach?: string }>} */
export const BOARD_FORM_JOBS = [
  // 보드
  { id: "board.create", area: "board", job: "새 보드 만들기(이름·설명·범위)", route: "POST /boards", via: { tool: "manage_board" } },
  { id: "board.edit", area: "board", job: "보드 이름·설명·보기 방식 바꾸기", route: "PUT /boards/:id", via: { tool: "manage_board" } },
  { id: "board.duplicate", area: "board", job: "보드 복제(새 학기용)", route: "POST /boards/:id/duplicate", via: { tool: "manage_board" } },
  { id: "board.members", area: "board", job: "보드 구성원 넣고 빼기", route: "POST|DELETE /boards/:id/members/users", via: { tool: "manage_board" } },
  { id: "board.writers", area: "board", job: "글쓴이 권한 주고 빼기", route: "POST|DELETE /boards/:id/writers/users", via: { tool: "manage_board" } },
  // 예전 역할별 읽기·쓰기·댓글 권한(permissionRead 등)은 화면에서 없어졌고, 접근은 구성원·글쓴이로 다룬다(BoardManage.tsx).
  { id: "board.permissions", area: "board", job: "보드 채팅·알림 켜고 끄기(보드 관리 화면의 설정)", route: "PUT /boards/:id (chatEnabled·notificationEvents)", via: { tool: "manage_board" } },
  { id: "board.cover", area: "board", job: "커버 이미지 바꾸기", route: "PUT /boards/:id/cover-image" },
  { id: "board.find", area: "board", job: "내 보드 찾기·목록", route: "GET /boards", reach: "findMyForm이 보드 이름으로 활동을 찾음(보드 자체 목록은 아님)" },
  // 게시글·댓글
  { id: "post.write", area: "post", job: "보드에 글 쓰기(본문·첨부·링크)", route: "POST /posts", via: { tool: "write_post" } },
  { id: "post.edit", area: "post", job: "내 글 고치기", route: "PUT /posts/:id", via: { tool: "write_post" } },
  { id: "post.survey", area: "post", job: "글에 설문 달기", route: "POST /posts (surveys)" },
  { id: "post.search", area: "post", job: "보드 글 찾기·읽기", route: "GET /posts/search", via: { tool: "read_board_posts" } },
  // 읽음 기록은 없다. /readers는 읽기 대상(볼 수 있는 사람)을 준다. 조회수(viewCount)만 남는다.
  { id: "post.readers", area: "post", job: "글을 볼 수 있는 사람·조회수 보기", route: "GET /posts/:id/readers", via: { tool: "read_board_posts" } },
  { id: "post.comment", area: "post", job: "댓글 달기·고치기·지우기", route: "POST|PUT|DELETE /comments", via: { tool: "comment_post" } },
  { id: "post.delete", area: "post", job: "글 하나 지우기(공개 글은 비공개 뒤)", route: "DELETE /posts/:id", via: { tool: "manage_post" } },
  { id: "post.pin", area: "post", job: "글 고정·해제(학교 관리자)", route: "PUT /posts/:id/pin", via: { tool: "manage_post" } },
  { id: "post.surveyStats", area: "post", job: "설문 결과 보기·내보내기", route: "GET /survey-responses/stats" },
  // 양식·활동 만들기
  { id: "form.create", area: "form", job: "활동(양식) 새로 만들기: 문항·종류·필수·선택지", route: "POST /alt-forms", via: { tool: "create_activity" } },
  { id: "form.editFields", area: "form", job: "문항 더하기·고치기·순서·조건 표시", route: "PUT /alt-forms/:id", via: { tool: "edit_activity" } },
  { id: "form.duplicate", area: "form", job: "활동 복제", route: "POST /alt-forms/:id/duplicate", via: { tool: "copy_activity" } },
  { id: "form.importExport", area: "form", job: "양식 가져오기·내보내기", route: "POST /alt-forms/import, GET /:id/export" },
  { id: "form.quiz", area: "form", job: "퀴즈 모드·정답·배점", route: "PUT /alt-forms/:id (quizSettings, correctAnswer, points)", via: { tool: "set_grading" } },
  { id: "form.assessment", area: "form", job: "평가 모드·루브릭·채점 방식", route: "PUT /alt-forms/:id (assessmentSettings, rubrics)", via: { tool: "set_grading" } },
  { id: "form.approvalLine", area: "form", job: "결재선·회람 설정", route: "PUT /alt-forms/:id (approvalLine, circulation)" },
  { id: "form.find", area: "form", job: "고칠 수 있는 내 활동 찾기", route: "GET /alt-forms", via: { tool: "find_my_form" } },
  // 활동 설정
  { id: "setting.visibility", area: "formSetting", job: "활동 공개·숨김", route: "PUT /alt-forms/:id", via: { setting: "activity.visibility" } },
  { id: "setting.openAt", area: "formSetting", job: "활동 시작(공개) 시각", route: "PUT /alt-forms/:id", via: { setting: "activity.openAt" } },
  { id: "setting.closeAt", area: "formSetting", job: "활동 마감 시각", route: "PUT /alt-forms/:id", via: { setting: "activity.closeAt" } },
  { id: "setting.resubmit", area: "formSetting", job: "제출 뒤 수정 허용", route: "PUT /alt-forms/:id", via: { setting: "activity.allowResubmit" } },
  { id: "setting.multiple", area: "formSetting", job: "여러 번 응답 허용", route: "PUT /alt-forms/:id", via: { setting: "activity.allowMultipleResponses" } },
  { id: "setting.share", area: "formSetting", job: "응답 서로 보기", route: "PUT /alt-forms/:id", via: { setting: "activity.shareResponses" } },
  { id: "setting.quizReveal", area: "formSetting", job: "퀴즈 정답·점수 공개 시점, 틀린 문항 표시", route: "PUT /alt-forms/:id (quizSettings)", via: { setting: "activity.answerReveal" } },
  { id: "setting.ownResponse", area: "formSetting", job: "제출한 본인 응답 보기", route: "PUT /alt-forms/:id", via: { setting: "activity.showOwnResponse" } },
  { id: "setting.required", area: "formSetting", job: "필수 응답 수·요일별 일정", route: "PUT /alt-forms/:id (requiredResponseCount, weekdaySchedule)" },
  // 응답·제출
  { id: "response.fill", area: "response", job: "내 응답 쓰기·임시 저장·제출", route: "POST /alt-sheet-rows, /draft" },
  { id: "response.bulk", area: "response", job: "여러 학생 응답 한꺼번에 넣기(CSV 포함)", route: "POST /alt-sheet-rows/bulk, /import-csv" },
  { id: "response.status", area: "response", job: "누가 냈는지·안 냈는지", route: "GET /alt-sheet-rows/submission-status", via: { tool: "get_form_submission_status" } },
  { id: "response.remind", area: "response", job: "안 낸 사람에게 알림 보내기", route: "POST /alt-sheet-rows/send-reminder", via: { tool: "remind_responses" } },
  { id: "response.read", area: "response", job: "응답 내용 읽고 정리", route: "GET /alt-sheet-rows", via: { tool: "read_form_responses" } },
  // 검토·결재·평가
  { id: "review.pending", area: "review", job: "내가 결재할 것 보기", route: "GET /alt-sheet-rows/pending-approvals", via: { tool: "get_pending_approvals" } },
  { id: "review.approve", area: "review", job: "결재·반려(여럿 한꺼번에)", route: "POST /alt-sheet-rows/bulk-approve", via: { tool: "decide_approvals" } },
  { id: "review.assess", area: "review", job: "응답에 점수·평가 쓰기", route: "PUT /alt-sheet-rows/:id/assessment", via: { tool: "grade_responses" } },
  // 앱 기록
  { id: "app.records", area: "app", job: "앱 기록 보기·더하기·고치기", route: "GET|POST|PATCH /alt-apps/:formId/records" },
  // 관리자 양식(시간표·강의계획서·출력·문서). 삭제·권한은 화면에서(skills/work form-admin cannot).
  { id: "adminForm.rename", area: "adminForm", job: "관리자 양식 이름 바꾸기", route: "PUT /forms/:id (title)", via: { tool: "manage_form" } },
  { id: "adminForm.copy", area: "adminForm", job: "관리자 양식 하나 복사", route: "POST /forms/:id/copy", via: { tool: "manage_form" } },
  { id: "adminForm.archive", area: "adminForm", job: "관리자 양식 보관·복원", route: "PUT /forms/:id/archive|restore", via: { tool: "manage_form" } },
  { id: "adminForm.permission", area: "adminForm", job: "관리자 양식 권한", route: "PUT /forms/:id (permissionView)" },
  { id: "app.publicLink", area: "app", job: "공개 링크 만들기·없애기", route: "POST|DELETE /alt-apps/:formId/public-links" },
  // 학기 준비(관리자 설정): 양식·보드처럼 화면 없이 끝까지 가는 길을 센다.
  { id: "adminSetup.readiness", area: "adminSetup", job: "학기 준비 상태·빠진 것 점검", route: "GET /seasons/:id", via: { tool: "get_season_setup" } },
  { id: "adminSetup.classrooms", area: "adminSetup", job: "학기 강의실 더하기", route: "PUT /seasons/:id/classrooms", via: { tool: "manage_season" } },
  { id: "adminSetup.subjects", area: "adminSetup", job: "학기 교과목 더하기", route: "PUT /seasons/:id/subjects", via: { tool: "manage_season" } },
  { id: "adminSetup.period", area: "adminSetup", job: "학기 시작·끝 날짜", route: "PUT /seasons/:id/period", via: { tool: "manage_season" } },
  { id: "adminSetup.createSeason", area: "adminSetup", job: "새 학기 만들기·복사", route: "POST /seasons", via: { tool: "manage_season" } },
  { id: "adminSetup.registrations", area: "adminSetup", job: "학기 사용자 등록·학년반 배정·등록 복사", route: "POST /registrations", via: { tool: "manage_registrations" } },
  { id: "adminSetup.seasonForms", area: "adminSetup", job: "학기 시간표·강의계획서 양식 지정", route: "PUT /seasons/:id/form/timetable|syllabus", via: { tool: "manage_season" } },
  { id: "adminSetup.evaluationForm", area: "adminSetup", job: "학기 평가 양식·항목 지정", route: "PUT /seasons/:id/form/evaluation", via: { tool: "manage_season" } },
];

/**
 * 끝까지 하는 길이 실제로 있는지 확인하고 영역별로 센다. 없는 도구·설정을 적어 두면 숫자가 부풀므로 그 줄은 error로 돌려준다.
 * @param {{ hasTool: (name: string) => boolean, hasSetting: (id: string) => boolean }} probe
 */
export const boardFormCoverage = ({ hasTool, hasSetting }, jobs = BOARD_FORM_JOBS) => {
  const errors = [];
  const rows = jobs.map((job) => {
    const via = job.via || null;
    let done = false;
    if (via?.tool) done = hasTool(via.tool) || (errors.push(`${job.id}: 도구 ${via.tool} 없음`), false);
    if (via?.setting) done = hasSetting(via.setting) || (errors.push(`${job.id}: 설정 ${via.setting} 없음`), false);
    return { ...job, done, reached: done || Boolean(job.reach) };
  });
  const byArea = Object.keys(AREAS).map((area) => {
    const mine = rows.filter((r) => r.area === area);
    return { area, label: AREAS[area], total: mine.length, done: mine.filter((r) => r.done).length, missing: mine.filter((r) => !r.done).map((r) => r.id) };
  });
  const done = rows.filter((r) => r.done).length;
  return { total: rows.length, done, rate: rows.length ? done / rows.length : 0, byArea, errors };
};
