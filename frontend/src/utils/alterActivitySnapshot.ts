import { clipText } from "utils/alterChatSnapshot";

/**
 * 활동 편집 화면이 Alter에 보내는 화면 글.
 *
 * 화면에 보이는 값(시작일·마감일·필수 표시·응답 설정)을 그대로 적는다.
 * 전에는 제목·설명·문항 이름과 형식만 보내 「마감일·필수 질문은 정보 없음」으로 답했다(#1442).
 */

type TSnapshotField = {
  label?: string;
  type?: string;
  required?: boolean;
};

type TSnapshotSettings = {
  openAt?: string;
  closeAt?: string;
  allowResubmit?: boolean;
  allowMultipleResponses?: boolean;
  requiredMode?: boolean;
  requiredResponseCount?: number;
  weekdaySchedule?: {
    enabled?: boolean;
    daysOfWeek?: number[];
    startTime?: string;
    endTime?: string;
    endDayOffset?: number;
  };
  quizMode?: boolean;
  assessmentMode?: boolean;
  shareResponses?: boolean;
};

export type TActivitySnapshotSource = {
  description?: string;
  fields?: TSnapshotField[];
  settings?: TSnapshotSettings;
};

const DAY = ["일", "월", "화", "수", "목", "금", "토"];
const NOT_SET = "(정하지 않음)";

/** 빌더 값 YYYY-MM-DDTHH:mm → 화면과 같은 YYYY-MM-DD HH:mm */
export const builderDateText = (value: unknown): string => {
  const text = String(value || "").trim();
  if (!text) return NOT_SET;
  return text.replace("T", " ").slice(0, 16);
};

const yesNo = (on: unknown) => (on ? "켬" : "끔");

const weekdayText = (ws: TSnapshotSettings["weekdaySchedule"]): string => {
  if (!ws?.enabled) return "";
  const days = (ws.daysOfWeek || [])
    .filter((d) => d >= 0 && d <= 6)
    .map((d) => DAY[d])
    .join("·");
  const offset = Number(ws.endDayOffset) > 0 ? ` (${ws.endDayOffset}일 뒤 종료)` : "";
  return `${days || "요일 없음"} ${ws.startTime || "?"}~${ws.endTime || "?"}${offset}`;
};

export const activitySnapshotFields = (
  cur: TActivitySnapshotSource,
  fieldCap: number
): Record<string, string> => {
  const fields = cur.fields || [];
  const s = cur.settings || {};
  const fieldLines = fields
    .slice(0, fieldCap)
    .map(
      (f, i) =>
        `${i + 1}. ${f.label || "(라벨 없음)"} (${f.type || "?"})${f.required ? " — 필수" : ""}`
    )
    .join("\n");
  const required = fields.filter((f) => f.required).map((f) => f.label || "(라벨 없음)");
  const out: Record<string, string> = {
    설명: clipText(cur.description, 800),
    필드목록: fieldLines || "(없음)",
    필드수: String(fields.length),
    필수질문: required.length ? `${required.length}개: ${required.join(", ")}` : "없음",
    시작일: builderDateText(s.openAt),
    마감일: builderDateText(s.closeAt),
    재제출: yesNo(s.allowResubmit),
    여러번응답: yesNo(s.allowMultipleResponses),
  };
  if (s.requiredMode) out.목표제출횟수 = String(s.requiredResponseCount ?? "");
  const weekday = weekdayText(s.weekdaySchedule);
  if (weekday) out.요일일정 = weekday;
  if (s.quizMode) out.퀴즈모드 = "켬";
  if (s.assessmentMode) out.평가모드 = "켬";
  if (s.shareResponses) out.응답공유 = "켬";
  return out;
};
