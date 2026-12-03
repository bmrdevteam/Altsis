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
  saturated: boolean;
  cover: string;
  tileBg: string;
  tileColor: string;
  tag: string;
  icon: FaceIcon;
};

export type StatusFace = {
  label: string;
  kind: "live" | "draft" | "end" | "soon";
};

const APP_PALETTE = ["#7e65c1", "#ffdc1a", "#0abbee", "#02c245", "#ff614a"];

const hashCover = (title: string) => {
  let h = 0;
  for (const c of title) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return APP_PALETTE[h % APP_PALETTE.length];
};

/** 카드 커버·아이콘·유형 태그. 앱은 채운 색, 양식은 밝은 커버. */
export const activityFace = (form: TAltForm): ActivityFace => {
  const title = form.title || "";
  if (form.kind === "app") {
    let icon: FaceIcon = "app";
    let cover = hashCover(title);
    if (/퀴즈|문제|시험/.test(title) || form.settings?.quizMode) {
      icon = "quiz";
      cover = "#7e65c1";
    } else if (/독서|책/.test(title)) {
      icon = "book";
      cover = "#ffdc1a";
    } else if (/실험|센서|과학/.test(title)) {
      icon = "flask";
      cover = "#0abbee";
    } else if (/일정|달력|캘린더/.test(title)) {
      icon = "calendar";
      cover = "#02c245";
    }
    return {
      saturated: true,
      cover,
      tileBg: "rgba(255,255,255,.9)",
      tileColor: "#000",
      tag: "앱",
      icon,
    };
  }
  if (form.settings?.quizMode) {
    return {
      saturated: false,
      cover: "#fafafa",
      tileBg: "#f4f2fb",
      tileColor: "#5b4a9a",
      tag: "퀴즈",
      icon: "quiz",
    };
  }
  if (form.settings?.assessmentMode) {
    return {
      saturated: false,
      cover: "#fafafa",
      tileBg: "#e6f4ff",
      tileColor: "#1677ff",
      tag: "평가",
      icon: "check",
    };
  }
  if (/설문/.test(title)) {
    return {
      saturated: false,
      cover: "#fafafa",
      tileBg: "#f6ffed",
      tileColor: "#389e0d",
      tag: "설문",
      icon: "doc",
    };
  }
  if (/공지|안내/.test(title)) {
    return {
      saturated: false,
      cover: "#fafafa",
      tileBg: "#fff7e6",
      tileColor: "#d46b08",
      tag: "공지",
      icon: "megaphone",
    };
  }
  return {
    saturated: false,
    cover: "#fafafa",
    tileBg: "#e6f4ff",
    tileColor: "#1677ff",
    tag: "과제",
    icon: "check",
  };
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
  color: string;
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
  const color = !d
    ? "#52c41a"
    : ratio >= 0.95
      ? "#52c41a"
      : ratio >= 0.6
        ? "#1677ff"
        : "#faad14";
  return { count: n, denom: d, ratio, color };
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

export const formatUpdatedDay = (iso?: string): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `수정 ${d.getMonth() + 1}월 ${d.getDate()}일`;
};

export const formatActivityWhen = (form: TAltForm): string => {
  const raw =
    form.settings?.closeAt ||
    form.occurrenceCloseAt ||
    form.settings?.openAt ||
    "";
  if (!raw) return form.isDraft ? "마감 없음" : "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "";
  const wd = "일월화수목금토"[d.getDay()];
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
  const time = hm === "00:00" ? "" : ` ${hm}`;
  return `${d.getMonth() + 1}월 ${d.getDate()}일(${wd})${time}`;
};
