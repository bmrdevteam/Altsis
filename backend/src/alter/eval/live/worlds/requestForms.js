/**
 * 칸이 여럿인 신청서들의 시험 양식(2026-12-30). 날짜 여러 개·사람·척도·답에 따라 보이는 칸·화면에서만 넣는 파일 칸·표로 된 문서 양식.
 * 학교에서 흔히 쓰는 꼴이고 이름·장소는 지어낸 값이다.
 */
import { PEOPLE } from "./proposalForm.js";

const BOARD = "b".repeat(24);
const field = (_id, label, type, extra = {}) => ({ _id, label, type, permission: "respondent", required: false, ...extra });
const need = { required: true };
const when = (fieldId, value) => ({ enabled: true, logic: "and", conditions: [{ fieldId, operator: "equals", value }] });
const form = (key, title, fields) => ({ _id: key.repeat(24), board: BOARD, title, kind: "form", isActive: true, isDraft: false, settings: { allowMultipleResponses: true }, fields, approvalGroups: [] });

const cells = (labels, width) => `<tr>${labels.map((label) => `<td>${label}</td><td${width ? ` colspan="${width}"` : ""}></td>`).join("")}</tr>`;
const wide = ["출장 기간", "출장지", "출장 목적", "주요 내용", "학교에 적용할 점"].map((label) => cells([label], 3));
const blank = `<tr>${"<td></td>".repeat(3)}</tr>`;
const REPORT = [
  `<h2 style="text-align: center">${"출장 복명서"}</h2>`,
  `<table><tbody>${cells(["출장자", "소속"])}${wide.join("")}</tbody></table>`,
  `<p>${"쓴 돈"}</p>`,
  `<table><tbody><tr>${["구분", "금액", "비고"].map((name) => `<th>${name}</th>`).join("")}</tr>${blank}${blank}</tbody></table>`,
  `<p>${"위와 같이 복명합니다."}</p>`,
].join("");

export const REQUEST_FORMS = [
  form("1", "출장 신청서", [
    field("note", "안내", "content", { content: "출장 사흘 전까지 냅니다." }),
    field("goal", "출장 목적", "text", need),
    field("place", "출장지", "text", need),
    field("from", "시작일", "date", need),
    field("to", "종료일", "date", need),
    field("way", "교통수단", "radio", { ...need, options: ["대중교통", "자가용", "학교 차량"] }),
    field("why", "자가용을 쓰는 까닭", "textarea", { ...need, displayCondition: when("way", "자가용") }),
    field("with", "함께 가는 교사", "userSelect"),
    field("cost", "출장비를 신청합니다", "checkbox"),
    field("paper", "공문 파일", "file"),
  ]),
  form("2", "특별실 사용 신청", [
    field("room", "특별실", "select", { ...need, options: ["과학실", "음악실", "시청각실", "강당"] }),
    field("days", "사용 날짜", "multiDate", { ...need, validation: { allowedDays: [1, 2, 3, 4, 5] } }),
    field("start", "시작 시각", "time", need),
    field("end", "끝 시각", "time", need),
    field("count", "사용 인원", "number", { ...need, validation: { min: 1, max: 60 } }),
    field("gear", "빌릴 장비", "multiSelect", { options: ["마이크", "빔 프로젝터", "의자", "음향 장비"] }),
    field("safe", "안전 수칙을 확인했습니다", "checkbox", need),
  ]),
  form("3", "시설 고장 신고", [
    field("where", "장소", "text", need),
    field("what", "고장 내용", "textarea", need),
    field("rush", "급한 정도", "scale", { ...need, validation: { min: 1, max: 5, minLabel: "천천히", maxLabel: "지금 바로" } }),
    field("photo", "고장 난 곳 사진", "file", need),
  ]),
  form("4", "초과 근무 신청서", [
    field("day", "근무 날짜", "date", need),
    field("kind", "근무 종류", "radio", { ...need, options: ["평일 저녁", "휴일"] }),
    field("off", "대신 쉴 날", "date", { ...need, displayCondition: when("kind", "휴일") }),
    field("hours", "근무 시간(시간)", "number", { ...need, validation: { min: 1, max: 8 } }),
    field("job", "할 일", "textarea", need),
    field("line", "결재자", "approval", { ...need, approvalLine: { steps: [{ order: 0, label: "부장", mode: "pick" }, { order: 1, label: "교장", mode: "fixed", approver: PEOPLE.principal }], circulation: { mode: "off", users: [] } } }),
  ]),
  form("5", "출장 복명서", [
    field("doc", "복명서", "docResponse", { ...need, content: REPORT }),
    field("line", "결재자", "approval", { ...need, approvalLine: { steps: [{ order: 0, label: "교장", mode: "fixed", approver: PEOPLE.principal }], circulation: { mode: "off", users: [] } } }),
  ]),
];
