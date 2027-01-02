/**
 * 기본 활동의 「출력」에 입히는 디자인. 누가 보는 서류인지에 따라 셋이다.
 *   cover 학생·학부모가 보는 서류: 그림이 든 색 표지 · calm 학교 안에서 결재하는 서류: 제목과 이름 칸에만 옅은 색 · 없음 공문(기안)
 * 결재란은 표지 안에 든다. 표의 선, 소제목, 결재란의 색은 이름 칸의 색을 따라 화면이 정한다(frontend utils/activityOutput/tone.ts).
 * 그림은 앱이 가진 파일이다(frontend/public/paper-art).
 */
/** main: 글자와 결재란 · deep: 표지의 면 · soft: 이름 칸 · line: 표의 선 · spark: 표지의 작은 글 */
export const TONES = Object.freeze({
  blue: { main: "#1d5f9b", deep: "#2273b9", soft: "#e8f2fb", line: "#a9cbe6", spark: "#ffe08a" },
  teal: { main: "#17655a", deep: "#1f7a6b", soft: "#e6f4f0", line: "#a3cfc5", spark: "#ffe08a" },
  green: { main: "#2e6b34", deep: "#3a7f41", soft: "#ebf5ea", line: "#aed2ae", spark: "#ffe49a" },
  violet: { main: "#4b3a9c", deep: "#5443ab", soft: "#f0eefb", line: "#c2bae8", spark: "#ffd98c" },
  rose: { main: "#a23a69", deep: "#b5457a", soft: "#fceef4", line: "#e8bbd0", spark: "#ffe3a8" },
  orange: { main: "#a8450f", deep: "#c2561a", soft: "#fef1e6", line: "#efc3a0", spark: "#ffeab0" },
  red: { main: "#a5342c", deep: "#b8413a", soft: "#fdefed", line: "#e9bab5", spark: "#ffe3a8" },
  navy: { main: "#1f3a68", deep: "#27477d", soft: "#eff3f9", line: "#aab9d3", spark: "#ffe08a" },
  amber: { main: "#7d5300", deep: "#96660a", soft: "#fcf4df", line: "#e0c583", spark: "#fff0bf" },
});

const cover = (tone, art, kicker) => ({ kind: "cover", tone: TONES[tone], art, kicker });
const calm = (tone) => ({ kind: "calm", tone: TONES[tone] });

/** 활동의 파일 이름 → 디자인. 없으면 꾸미지 않는다 */
export const OUTPUT_LOOKS = Object.freeze({
  // ── 학생과 보호자
  "activity-absence.json": cover("blue", "calendar", "출결"),
  "activity-early-leave.json": cover("orange", "clock", "출결"),
  "activity-field-study.json": cover("teal", "trip", "교외체험학습"),
  "activity-field-study-report.json": cover("teal", "trip", "교외체험학습"),
  "activity-consent.json": cover("blue", "bus", "행사와 체험학습"),
  "activity-privacy-consent.json": cover("violet", "lock", "학기 초 동의"),
  "activity-ai-consent.json": cover("blue", "robot", "인공지능과 함께 배우기"),
  "activity-photo-consent.json": cover("orange", "camera", "학교의 기록"),
  "activity-online-service-consent.json": cover("teal", "laptop", "온라인 수업"),
  "activity-work-consent.json": cover("rose", "palette", "나의 작품"),
  "activity-health-consent.json": cover("red", "medicine", "건강과 안전"),
  "activity-device-consent.json": cover("green", "tablet", "빌려 쓰는 기기"),
  "activity-counsel-consent.json": cover("teal", "talk", "마음 돌봄"),
  "activity-research-consent.json": cover("navy", "lens", "함께하는 연구"),
  "activity-medication.json": cover("rose", "medicine", "보건실"),
  "activity-health-visit.json": cover("rose", "medicine", "보건실"),
  "activity-certificate.json": cover("navy", "scroll", "증명서"),
  "activity-contest.json": cover("orange", "trophy", "대회와 활동"),
  "activity-dorm-leave.json": cover("violet", "moon", "생활관"),
  "activity-volunteer.json": cover("green", "hands", "봉사활동"),
  "activity-tuition-support.json": cover("green", "sprout", "교육비 지원"),
  "activity-counsel-record.json": cover("teal", "talk", "상담"),
  "activity-complaint.json": cover("blue", "talk", "학교에 바라는 것"),
  "activity-club-journal.json": cover("rose", "club", "동아리"),
  "activity-project-plan.json": cover("violet", "rocket", "나의 프로젝트"),
  "activity-school-visit.json": cover("teal", "school", "방문을 환영합니다"),
  "activity-admission.json": cover("blue", "school", "입학"),
  "activity-admission-confirm.json": cover("blue", "school", "입학"),
  "activity-instructor-application.json": cover("orange", "board", "함께할 강사를 찾습니다"),
  "activity-class-observation.json": cover("green", "board", "함께 배우는 교사"),
  "activity-safety-lesson.json": cover("orange", "helmet", "안전교육"),
  // ── 교직원
  "activity-award.json": calm("amber"),
  "activity-purchase.json": calm("navy"),
  "activity-settlement.json": calm("navy"),
  "activity-quotes.json": calm("navy"),
  "activity-budget-request.json": calm("navy"),
  "activity-instructor-pay.json": calm("navy"),
  "activity-work-leave.json": calm("teal"),
  "activity-trip-report.json": calm("teal"),
  "activity-site-survey.json": calm("teal"),
  "activity-meeting.json": calm("violet"),
  "activity-committee.json": calm("violet"),
  "activity-interview.json": calm("violet"),
  "activity-event-report.json": calm("orange"),
  "activity-accident.json": calm("red"),
  "activity-safety-check.json": calm("red"),
  "activity-repair.json": calm("blue"),
  "activity-reservation.json": calm("blue"),
  "activity-enrollment-change.json": calm("blue"),
  // ── 영어
  "activity-en-absence.json": cover("blue", "calendar", "Attendance"),
  "activity-en-field-trip.json": cover("teal", "bus", "Field trips"),
  "activity-en-health.json": cover("rose", "medicine", "Health office"),
  "activity-en-medication.json": cover("rose", "medicine", "Health office"),
  "activity-en-media-technology.json": cover("violet", "lock", "Start of the year"),
  "activity-en-ai-permission.json": cover("blue", "robot", "Learning with AI"),
  "activity-en-admission.json": cover("blue", "school", "Admissions"),
  "activity-en-incident.json": calm("red"),
  "activity-en-reimbursement.json": calm("navy"),
  "activity-en-staff-leave.json": calm("teal"),
  "activity-en-support-referral.json": calm("violet"),
});
