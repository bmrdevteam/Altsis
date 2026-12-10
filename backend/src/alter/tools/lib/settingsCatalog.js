/**
 * Alter가 대신 바꿀 수 있는 설정의 목록(카탈로그).
 * 설정 하나는 한 줄: 부르는 말, 대상(본인·활동·학기), 값 모양, 누가 바꿀 수 있는지, 지금 값을 읽고 바꾸는 법.
 * 도구는 find_settings·change_setting 둘뿐이고, 새 설정을 지원하려면 여기 한 줄을 더한다.
 * 권한은 각 설정 화면과 같다: 본인 설정은 본인, 활동은 작성자·보드 관리자·학교 관리자(비공개는 작성자),
 * 학기 권한은 그 학교 관리자.
 */

import { AltForm, Board, Season } from "../../../models/index.js";
import { applyWeekdayScheduleNormalize, canModifyForm, validateExclusiveFormModes } from "../../../services/altForms.js";
import { getOrCreateCalendarSetting } from "../../../services/calendarSettings.js";
import {
  applySeasonPermission,
  getSeasonPermissionField,
  SEASON_PERMISSION_LABELS,
} from "../../../services/seasonPermissions.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { DATE_RE, seoulDateTime, seoulLabel, TIME_RE } from "./wallTime.js";

const ID_RE = /^[a-f0-9]{24}$/;
const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];
const NONE_RE = /^(없음|없애|지움|지워|해제|끄기|null|none|-)$/i;

/* ---------- 값 읽기·쓰기 ---------- */

/** [1,2,3,4,5] → "월~금", [0,6] → "일, 토". 일요일이 주의 첫날(0)이다. */
export const describeDays = (days) => {
  const sorted = [...new Set(days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
  if (sorted.length === 7) return "일~토(매일)";
  const runs = [];
  for (const d of sorted) {
    const last = runs[runs.length - 1];
    if (last && d === last[1] + 1) last[1] = d;
    else runs.push([d, d]);
  }
  return runs
    .map(([a, b]) =>
      a === b ? DAY_NAMES[a] : b === a + 1 ? `${DAY_NAMES[a]}, ${DAY_NAMES[b]}` : `${DAY_NAMES[a]}~${DAY_NAMES[b]}`
    )
    .join(", ");
};

/** "월~금", "평일", "주말", "월,수,금", "1,2,3" → 요일 번호 배열. 모르면 null. */
export const parseDays = (text) => {
  const raw = String(text || "").replace(/\s+/g, "").replace(/요일/g, "");
  if (!raw) return null;
  if (/^(평일|주중)$/.test(raw)) return [1, 2, 3, 4, 5];
  if (/^주말$/.test(raw)) return [0, 6];
  if (/^(매일|전체|모두|일~토|월~일)$/.test(raw)) return [0, 1, 2, 3, 4, 5, 6];
  const out = new Set();
  for (const part of raw.split(/[,·/]/)) {
    if (!part) continue;
    const range = part.split(/[~\-부터까지]+/).filter(Boolean);
    const toNum = (p) => (/^[0-6]$/.test(p) ? Number(p) : DAY_NAMES.indexOf(p));
    if (range.length === 2) {
      let a = toNum(range[0]);
      const b = toNum(range[1]);
      if (a < 0 || b < 0) return null;
      // "월~일"처럼 일요일로 끝나면 일요일까지 넣는다.
      for (let i = 0; i < 7; i += 1) {
        out.add(a);
        if (a === b) break;
        a = (a + 1) % 7;
      }
    } else if (range.length === 1) {
      const n = toNum(range[0]);
      if (n < 0) return null;
      out.add(n);
    } else return null;
  }
  return out.size ? [...out].sort((x, y) => x - y) : null;
};

const TRUE_RE = /^(true|on|yes|켜기|켜|켬|켜기로|허용|허용함|예|네|열기|열어|열림|사용|켜짐)$/i;
const FALSE_RE = /^(false|off|no|끄기|꺼|끔|끄기로|막기|막음|아니오|아니요|닫기|닫아|닫힘|사용안함|안함|꺼짐|금지)$/i;

/** 켜기/끄기 말 → boolean. 모르면 null. */
export const parseBoolean = (text) => {
  const raw = String(text ?? "").replace(/\s+/g, "");
  if (TRUE_RE.test(raw)) return true;
  if (FALSE_RE.test(raw)) return false;
  return null;
};

/** "2026-12-20 18:00", "2026-12-20"(그날 끝 또는 시작), "없음" → Date | null(없앰). 모르면 undefined. */
export const parseSeoulDateTime = (text, edge = "end") => {
  const raw = String(text || "").trim();
  if (NONE_RE.test(raw)) return null;
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]+(\d{1,2}:\d{2}))?$/);
  if (!m || !DATE_RE.test(m[1])) return undefined;
  const time = m[2] ? m[2].padStart(5, "0") : edge === "end" ? "23:59" : "00:00";
  if (!TIME_RE.test(time)) return undefined;
  return seoulDateTime(m[1], time) || undefined;
};

const showDateTime = (value) => (value ? seoulLabel(value) : "없음");
const onOff = (value) => (value ? "켜짐" : "꺼짐");

/* ---------- 대상 찾기 ---------- */

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "성경 통독" → 띄어쓰기와 상관없이 그 말이 들어 있는 제목을 찾는 정규식 */
export const titlePattern = (query) => {
  const compact = String(query || "").replace(/\s+/g, "");
  if (!compact) return null;
  return new RegExp([...compact].map(escapeRegex).join("\\s*"), "i");
};

const boardName = (board) => String(board?.name || board?.title || "보드");

/**
 * 이 사용자가 고칠 수 있는, 이 학교의 활동 후보. 같은 이름이 여럿이면 모두.
 * target은 활동 이름이나 id. "보드이름/활동이름"이면 보드로도 좁힌다.
 */
export const findEditableActivities = async (ctx, target) => {
  const schoolId = ctx.school?._id || ctx.schoolId;
  const text = String(target || "").trim();
  if (!schoolId || !text) return [];
  const [boardPart, activityPart] = text.includes("/") ? text.split("/", 2) : ["", text];
  const filter = { school: schoolId, isActive: { $ne: false } };
  if (ID_RE.test(activityPart.trim())) filter._id = activityPart.trim();
  else {
    const pattern = titlePattern(activityPart);
    if (!pattern) return [];
    filter.title = pattern;
  }
  const forms = await AltForm(ctx.academyId).find(filter).sort({ updatedAt: -1 }).limit(30);
  if (!forms.length) return [];
  const boards = await Board(ctx.academyId).find({ _id: { $in: [...new Set(forms.map((f) => String(f.board)))] } });
  const byId = new Map(boards.map((b) => [String(b._id), b]));
  const boardPattern = boardPart ? titlePattern(boardPart) : null;
  const rows = forms
    .map((form) => ({ form, board: byId.get(String(form.board)) }))
    .filter(({ form, board }) => board && canModifyForm(form, board, ctx.user))
    .filter(({ board }) => !boardPattern || boardPattern.test(boardName(board)))
    .map(({ form, board }) => ({
      kind: "activity",
      id: String(form._id),
      label: `「${form.title}」(${boardName(board)})`,
      // 선택지로 보여 줄 때의 답. "보드/활동"이면 이 함수가 다시 그대로 찾는다.
      pick: `${boardName(board)}/${form.title}`.slice(0, 60),
      state: form.isDraft ? "비공개" : "공개",
      form,
      board,
    }));
  // "성경 통독"이 "성경 통독 2반"에도 들어 있으므로, 제목이 똑같은 활동이 하나면 그것을 고른다.
  if (rows.length > 1) {
    const want = activityPart.replace(/\s+/g, "");
    const exact = rows.filter(({ form }) => String(form.title || "").replace(/\s+/g, "") === want);
    if (exact.length === 1) return exact;
  }
  return rows;
};

const loadSeason = async (ctx) => {
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  if (!ID_RE.test(seasonId)) return null;
  return Season(ctx.academyId).findById(seasonId);
};

const seasonName = (season) => [season?.year, season?.term].filter(Boolean).join(" ") || "이번 학기";

/**
 * 설정의 대상 하나를 정한다. 여럿이면 candidates, 없으면 error.
 * @returns {Promise<{ target?: object, candidates?: object[], error?: string }>}
 */
export const resolveTarget = async (setting, ctx, targetText) => {
  if (setting.target === "self") {
    return { target: { kind: "self", id: String(ctx.user?._id || ""), label: "내 설정" } };
  }
  if (setting.target === "season") {
    const season = await loadSeason(ctx);
    if (!season) return { error: "학기를 찾지 못했습니다." };
    if (!isSchoolManager(ctx.user, season.school)) {
      return { error: "학기 권한은 이 학교의 관리자만 바꿀 수 있습니다. 학교 관리자에게 요청해 주세요." };
    }
    return { target: { kind: "season", id: String(season._id), label: seasonName(season), season } };
  }
  if (setting.target === "activity") {
    if (!String(targetText || "").trim()) return { error: "어느 활동인지 target에 활동 이름을 넣어 주세요." };
    const rows = await findEditableActivities(ctx, targetText);
    if (!rows.length) {
      return {
        error:
          "고칠 수 있는 활동을 찾지 못했습니다. 활동은 작성자·보드 관리자·학교 관리자만 바꿀 수 있고, 비공개 활동은 작성자만 바꿀 수 있습니다.",
      };
    }
    if (rows.length > 1) return { candidates: rows.slice(0, 5) };
    return { target: rows[0] };
  }
  return { error: "대상을 알 수 없는 설정입니다." };
};

/* ---------- 활동 설정 저장 ---------- */

const saveActivity = async (ctx, target, mutate) => {
  const { form, board } = target;
  mutate(form);
  if (form.settings) {
    const wsErr = applyWeekdayScheduleNormalize(form.settings);
    if (wsErr?.error) throw Object.assign(new Error(wsErr.error), { userMessage: wsErr.error });
    const modeErr = validateExclusiveFormModes(form.settings);
    if (modeErr) throw Object.assign(new Error(modeErr), { userMessage: modeErr });
    const { openAt, closeAt } = form.settings;
    if (openAt && closeAt && new Date(openAt) >= new Date(closeAt)) {
      const message = "시작 시각이 마감 시각보다 앞서야 합니다.";
      throw Object.assign(new Error(message), { userMessage: message });
    }
    form.markModified("settings");
  }
  await form.save();
  // 공개·마감이 바뀌면 마감 일정을 화면과 같이 맞춘다. 알림 서비스가 무거워 저장할 때만 불러온다.
  import("../../../services/altFormCalendar.js")
    .then(({ syncFormCalendar }) => syncFormCalendar(ctx.academyId, form, board, ctx.user))
    .catch(() => {});
};

const activitySetting = (key, extra) => ({
  target: "activity",
  area: "활동",
  read: (ctx, t) => t.form.settings?.[key],
  apply: (ctx, t, value) =>
    saveActivity(ctx, t, (form) => {
      if (!form.settings) form.settings = {};
      form.settings[key] = value;
    }),
  refresh: "boards",
  ...extra,
});

const booleanValue = {
  valueHint: "켜기 또는 끄기",
  parse: (text) => {
    const v = parseBoolean(text);
    return v === null ? { error: "켜기 또는 끄기로 알려 주세요." } : { value: v };
  },
  show: onOff,
};

const seasonPermissionSetting = (type, role) => ({
  id: `season.${type}.${role}`,
  label: `${SEASON_PERMISSION_LABELS[type]} 권한(${role === "teacher" ? "교사" : "학생"})`,
  area: "학기",
  target: "season",
  aliases: [
    `${SEASON_PERMISSION_LABELS[type]}권한`,
    `${SEASON_PERMISSION_LABELS[type]}`,
    role === "teacher" ? "교사" : "학생",
    ...(type === "syllabus" ? ["개설권한", "강의계획서"] : []),
  ],
  valueHint: "열기 또는 닫기",
  parse: (text) => {
    const v = parseBoolean(text);
    return v === null ? { error: "열기 또는 닫기로 알려 주세요." } : { value: v };
  },
  show: (v) => (v ? "열림" : "닫힘"),
  read: (ctx, t) => Boolean(t.season[getSeasonPermissionField(type)]?.[role]),
  note: (ctx, t) => {
    const n = (t.season[getSeasonPermissionField(type)]?.exceptions || []).length;
    return n ? `예외로 따로 지정한 ${n}명은 그대로 둡니다.` : "";
  },
  apply: (ctx, t, value) =>
    applySeasonPermission(ctx.academyId, t.season, getSeasonPermissionField(type), { [role]: value }),
  refresh: "season",
});

/* ---------- 카탈로그 ---------- */

export const SETTINGS = [
  {
    id: "calendar.visibleDays",
    label: "일정 주간 보기 표시 요일",
    area: "일정",
    target: "self",
    aliases: ["표시요일", "주간표시", "주간보기", "요일", "평일만", "주말숨기기", "캘린더요일"],
    valueHint: "요일 목록(예: 월~금, 평일, 월,수,금)",
    parse: (text) => {
      const days = parseDays(text);
      return days ? { value: days } : { error: "요일을 알아듣지 못했습니다. 예: 월~금, 평일, 월,수,금" };
    },
    show: (v) => describeDays(v || [0, 1, 2, 3, 4, 5, 6]),
    same: (a, b) => (a || [0, 1, 2, 3, 4, 5, 6]).join() === (b || []).join(),
    read: async (ctx) => (await getOrCreateCalendarSetting(ctx.academyId, ctx.user)).visibleDays,
    apply: async (ctx, t, value) => {
      const setting = await getOrCreateCalendarSetting(ctx.academyId, ctx.user);
      setting.visibleDays = value;
      await setting.save();
    },
    refresh: "calendarSettings",
  },
  {
    id: "calendar.referenceTime",
    label: "일정 주간 보기 기준 시각(처음 보이는 시각)",
    area: "일정",
    target: "self",
    aliases: ["기준시각", "기준시간", "시작시각", "처음보이는시간", "스크롤"],
    valueHint: "HH:mm 또는 없음",
    parse: (text) => {
      const raw = String(text || "").trim();
      if (NONE_RE.test(raw)) return { value: null };
      const t = raw.padStart(5, "0");
      return TIME_RE.test(t) ? { value: t } : { error: "시각은 09:00처럼 알려 주세요." };
    },
    show: (v) => v || "없음",
    read: async (ctx) => (await getOrCreateCalendarSetting(ctx.academyId, ctx.user)).referenceTime || null,
    apply: async (ctx, t, value) => {
      const setting = await getOrCreateCalendarSetting(ctx.academyId, ctx.user);
      setting.referenceTime = value;
      await setting.save();
    },
    refresh: "calendarSettings",
  },
  {
    id: "activity.visibility",
    label: "활동 공개 여부",
    area: "활동",
    target: "activity",
    aliases: ["공개", "비공개", "숨기기", "감추기", "보이기", "게시"],
    valueHint: "공개 또는 비공개",
    parse: (text) => {
      const raw = String(text || "").replace(/\s+/g, "");
      if (/^(비공개|private|숨기기|숨김|감추기)$/i.test(raw)) return { value: "private" };
      if (/^(공개|public|게시|보이기)$/i.test(raw)) return { value: "public" };
      return { error: "공개 또는 비공개로 알려 주세요." };
    },
    show: (v) => (v === "private" ? "비공개" : "공개"),
    read: (ctx, t) => (t.form.isDraft ? "private" : "public"),
    note: (ctx, t, value) =>
      value === "private"
        ? "비공개가 되면 작성자만 보고, 다른 사람의 목록·할 일·마감 일정에서 빠집니다."
        : "공개가 되면 보드 구성원에게 보이고 할 일·마감 일정에 들어갑니다.",
    apply: (ctx, t, value) =>
      saveActivity(ctx, t, (form) => {
        form.isDraft = value === "private";
      }),
    refresh: "boards",
  },
  activitySetting("closeAt", {
    id: "activity.closeAt",
    label: "활동 마감 시각",
    aliases: ["마감", "마감일", "마감시각", "기한", "연장", "닫는시각"],
    valueHint: "YYYY-MM-DD HH:mm(날짜만 주면 그날 23:59) 또는 없음",
    parse: (text) => {
      const v = parseSeoulDateTime(text, "end");
      return v === undefined ? { error: "마감은 2026-12-20 18:00처럼 알려 주세요." } : { value: v };
    },
    show: showDateTime,
    same: (a, b) => String(a ? new Date(a).getTime() : "") === String(b ? new Date(b).getTime() : ""),
  }),
  activitySetting("openAt", {
    id: "activity.openAt",
    label: "활동 시작(공개) 시각",
    aliases: ["시작", "시작일", "여는시각", "오픈", "열리는시각"],
    valueHint: "YYYY-MM-DD HH:mm(날짜만 주면 그날 00:00) 또는 없음",
    parse: (text) => {
      const v = parseSeoulDateTime(text, "start");
      return v === undefined ? { error: "시작은 2026-12-14 09:00처럼 알려 주세요." } : { value: v };
    },
    show: showDateTime,
    same: (a, b) => String(a ? new Date(a).getTime() : "") === String(b ? new Date(b).getTime() : ""),
  }),
  activitySetting("allowResubmit", {
    id: "activity.allowResubmit",
    label: "제출 뒤 응답 수정 허용",
    aliases: ["응답수정", "수정허용", "재제출", "다시제출", "고치기"],
    ...booleanValue,
  }),
  activitySetting("allowMultipleResponses", {
    id: "activity.allowMultipleResponses",
    label: "여러 번 응답 허용",
    aliases: ["복수응답", "여러번", "중복응답", "여러개응답"],
    ...booleanValue,
  }),
  activitySetting("shareResponses", {
    id: "activity.shareResponses",
    label: "응답 서로 보기(공유)",
    aliases: ["응답공유", "서로보기", "다른학생응답", "공유"],
    ...booleanValue,
  }),
  activitySetting("showOwnResponse", {
    id: "activity.showOwnResponse",
    label: "제출한 본인 응답 보기",
    aliases: ["내응답보기", "본인응답", "제출내용보기"],
    ...booleanValue,
  }),
  ...["evaluation", "syllabus", "enrollment"].flatMap((type) =>
    ["teacher", "student"].map((role) => seasonPermissionSetting(type, role))
  ),
];

export const getSetting = (id) => SETTINGS.find((s) => s.id === id) || null;

/**
 * 요청 말로 설정을 고른다. 이름·별칭이 말에 들어 있는 만큼 점수를 준다.
 * 아무것도 맞지 않으면 빈 배열(그러면 도구가 전체 목록을 보여 준다).
 */
export const matchSettings = (query, limit = 6) => {
  const compact = String(query || "").replace(/\s+/g, "");
  if (!compact) return [];
  return SETTINGS.map((s) => {
    const words = [s.label.replace(/\s+|\(.*?\)/g, ""), ...(s.aliases || []), s.area];
    const score = words.reduce((n, w) => (w && compact.includes(w.replace(/\s+/g, "")) ? n + w.length : n), 0);
    return { s, score };
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.s);
};

/** 같은 값인가. 설정마다 비교법이 다르면 same을 둔다. */
export const sameValue = (setting, a, b) =>
  typeof setting.same === "function" ? setting.same(a, b) : JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
