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
/** 결재선. 사람은 낼 때 고른다 */
export const approval = (label, ...steps) =>
  field("approval", label, {
    ...REQUIRED,
    approvalLine: { steps: steps.map((name, order) => ({ order, label: name, mode: "pick" })), circulation: { mode: "off", users: [] } },
  });
export const circulation = () => field("circulation", "회람", { circulation: { mode: "pick", users: [] } });

/** `name` 칸에서 answers 가운데 하나를 골랐을 때만 보인다. 칸 번호는 만들 때 채운다 */
export const when = (name, ...answers) => ({ when: { name, answers } });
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
