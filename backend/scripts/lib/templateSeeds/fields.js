/**
 * 보드 활동 템플릿의 칸·설정을 짧게 적는 도구. activities.js와 activities/ 아래 정의가 함께 쓴다.
 */
export const REQUIRED = { required: true };
/** 받는 사람(관리자·교사)이 적는 칸. 응답한 사람에게도 보인다 */
export const REPLY = { permission: "owner", visibleToRespondent: true };
/** 받는 사람만 보는 칸 */
export const PRIVATE = { permission: "owner", visibleToRespondent: false };

export const field = (type, label, extra = {}) => ({ label, type, required: false, ...extra });
export const choice = (type, label, options, extra) => field(type, label, { options, ...extra });
export const guide = (content, label = "안내") => field("content", label, { content });
export const paper = (label, content, extra) => field("docResponse", label, { content, ...extra });
/** 학생 한 사람. 고르면 학년과 반이 문서에 들어간다 */
export const student = (label, extra) => field("userSelect", label, { validation: { people: "student" }, ...extra });
/** 표만 쓰는 칸. 「수량 × 단가」를 금액 열에 채운다(src/utils/activityCalc.js) */
export const priced = (label, heads, rows, extra) => paper(label, table(heads, rows), { validation: { table: { product: { left: "수량", right: "단가", target: "금액" } } }, ...extra });
/** 셈한 값이 들어가는 숫자 칸. 칸은 이름으로 가리키고 번호는 만들 때 채운다 */
export const total = (label, name, column, extra) => field("number", label, { calc: { op: "sum", field: name, column }, ...extra });
export const difference = (label, left, right, extra) => field("number", label, { calc: { op: "minus", left, right }, ...extra });
/** 결재선. 사람은 낼 때 고른다 */
export const approval = (label, ...steps) =>
  field("approval", label, {
    ...REQUIRED,
    approvalLine: { steps: steps.map((name, order) => ({ order, label: name, mode: "pick" })), circulation: { mode: "off", users: [] } },
  });
export const circulation = () => field("circulation", "회람", { circulation: { mode: "pick", users: [] } });

/** `name` 칸에서 answers 가운데 하나를 골랐을 때만 보인다. 칸 번호는 만들 때 채운다 */
export const when = (name, ...answers) => ({ when: { name, answers } });
/** 셈한 값이 나왔고 0이 아닐 때만 보인다 */
export const whenNotZero = (name) => ({ whenNotZero: name });
/** 낸 응답에서 다음 활동을 이어 쓴다. map은 { 이 활동의 칸: 다음 활동의 칸 } */
export const nextActivity = (title, label, when, map) => ({ next: { title, label, when, map } });
/** 교직원에게만 보이는 활동 */
export const STAFF_ONLY = { members: { groups: { manager: true, teacher: true, student: false, parent: false }, users: [] } };
/** 같은 것을 정해진 수까지만 받는다 */
export const limit = (allowedCount) => ({ duplicateCheck: { enabled: true, mode: "free", allowedCount } });
export const WEEKDAYS = { validation: { allowedDays: [1, 2, 3, 4, 5] } };
export const GRADES = ["1학년", "2학년", "3학년"];

export const row = (cells) => `| ${cells.join(" | ")} |`;
export const table = (heads, count) => [row(heads), row(heads.map(() => "---")), ...Array.from({ length: count }, () => row(heads.map(() => " ")))].join("\n");

/** 여러 번 내고 고칠 수 있다(신청) */
export const REPEATED = { allowResubmit: true, allowMultipleResponses: true, showOwnResponse: true };
/** 한 번 내고 고칠 수 있다(조사, 동의) */
export const ONCE = { allowResubmit: true, requiredMode: true, showOwnResponse: true };
/** 한 학기 동안 이만큼은 낸다(일지) */
export const journal = (requiredResponseCount) => ({ ...REPEATED, requiredResponseCount, requiredMode: true });
export const ASSESSED = { ...ONCE, assessmentMode: true, assessmentSettings: { revealOn: "finalized", finalEvaluation: { mode: "both" } } };

export const rubric = (id, title, ...descriptions) => ({
  id,
  title,
  levels: ["잘함", "보통", "노력 필요"].map((label, index) => ({ id: `${id}-l${index + 1}`, label, description: descriptions[index], points: 3 - index })),
});
export const graded = (...rubricIds) => ({ gradingMethod: "rubric", rubricIds });

export const GUARDIAN = [field("text", "보호자 성명", REQUIRED), field("text", "보호자 연락처", REQUIRED), field("signature", "보호자 서명", REQUIRED)];
