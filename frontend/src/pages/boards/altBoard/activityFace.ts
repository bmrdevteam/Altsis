import { TAltForm } from "types/altForm";

export type FaceIcon =
  | "quiz"
  | "book"
  | "flask"
  | "calendar"
  | "check"
  | "doc"
  | "megaphone"
  | "app";

export type ActivityFace = {
  tag: string;
  icon: FaceIcon;
};

export type StatusFace = {
  label: string;
  kind: "live" | "draft" | "end" | "soon";
};

/** 카드 아이콘·유형 태그. 색은 화면 토큰이 정한다. */
export const activityFace = (form: TAltForm): ActivityFace => {
  const title = form.title || "";
  if (form.kind === "app") {
    let icon: FaceIcon = "app";
    if (/퀴즈|문제|시험/.test(title) || form.settings?.quizMode) icon = "quiz";
    else if (/독서|책/.test(title)) icon = "book";
    else if (/실험|센서|과학/.test(title)) icon = "flask";
    else if (/일정|달력|캘린더/.test(title)) icon = "calendar";
    return { tag: "앱", icon };
  }
  if (form.settings?.quizMode) return { tag: "퀴즈", icon: "quiz" };
  if (form.settings?.assessmentMode) return { tag: "평가", icon: "check" };
  if (/설문/.test(title)) return { tag: "설문", icon: "doc" };
  if (/공지|안내/.test(title)) return { tag: "공지", icon: "megaphone" };
  return { tag: "과제", icon: "check" };
};

export const activityStatusFace = (form: TAltForm): StatusFace => {
  if (form.isDraft || form.appStatus === "draft") {
    return { label: "초안", kind: "draft" };
  }
  const now = new Date();
  if (form.settings?.closeAt && new Date(form.settings.closeAt) < now) {
    return { label: "마감", kind: "end" };
  }
  if (form.appStatus === "closed") return { label: "마감", kind: "end" };
  if (form.settings?.openAt && new Date(form.settings.openAt) > now) {
    return { label: "예정", kind: "soon" };
  }
  if (form.kind !== "app" && /공지|안내/.test(form.title || "")) {
    return { label: "게시됨", kind: "live" };
  }
  if (form.settings?.directInputMode) {
    return { label: "직접입력", kind: "soon" };
  }
  return { label: "진행 중", kind: "live" };
};

export type SubmissionProgress = {
  count: number;
  denom: number | null;
  ratio: number;
};

/** 제출이 있으면 항상 막대. 분모가 없으면 개수만 같은 방식으로 보여 준다. */
export const submissionProgress = (
  count: number | undefined,
  denom: number | null
): SubmissionProgress | null => {
  const n = count ?? 0;
  if (n <= 0) return null;
  const d = denom && denom > 0 ? denom : null;
  const ratio = d ? Math.max(0, Math.min(1, n / d)) : 0.7;
  return { count: n, denom: d, ratio };
};

export const deadlineChip = (
  closeAt?: string | null
): { text: string; tone: "hot" | "mid" | "cool" } | null => {
  if (!closeAt) return null;
  const ms = new Date(closeAt).getTime() - Date.now();
  if (ms <= 0) return null;
  const days = Math.floor(ms / (24 * 60 * 60 * 1000));
  if (days <= 0) return { text: "오늘", tone: "hot" };
  if (days <= 2) return { text: `D-${days}`, tone: "mid" };
  return { text: `D-${days}`, tone: "cool" };
};

const pad2 = (n: number) => String(n).padStart(2, "0");

/** 화면 공통 날짜 표기: 2026.12.05 (시간이 있으면 2026.12.05 14:30) */
export const formatDotDate = (
  value?: string | number | Date | null,
  withTime = false
): string => {
  if (value === undefined || value === null || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const day = `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(
    d.getDate()
  )}`;
  if (!withTime) return day;
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return hm === "00:00" ? day : `${day} ${hm}`;
};

export const formatUpdatedDay = (iso?: string): string => {
  const day = formatDotDate(iso);
  return day ? `수정 ${day}` : "";
};

export const formatActivityWhen = (form: TAltForm): string => {
  const raw =
    form.settings?.closeAt ||
    form.occurrenceCloseAt ||
    form.settings?.openAt ||
    "";
  if (!raw) return form.isDraft ? "마감 없음" : "";
  return formatDotDate(raw, true);
};
