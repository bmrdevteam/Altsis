/**
 * Alter가 대신 바꿀 수 있는 설정의 목록(카탈로그).
 * 설정 하나는 한 줄: 부르는 말, 대상(본인·활동·학기), 값 모양, 누가 바꿀 수 있는지, 지금 값을 읽고 바꾸는 법.
 * 도구는 find_settings·change_setting 둘뿐이고, 새 설정을 지원하려면 여기 한 줄을 더한다.
 * 권한은 각 설정 화면과 같다: 본인 설정은 본인, 활동은 작성자·보드 관리자·학교 관리자(비공개는 작성자),
 * 학기 권한은 그 학교 관리자.
 */

import { Academy, AltForm, Board, School, Season } from "../../../models/index.js";
import { settleFormPeriod } from "../../../services/formPeriod.js";
import { applyWeekdayScheduleNormalize, canModifyForm, syncWeekdayRequiredCount, validateExclusiveFormModes } from "../../../services/altForms.js";
import { zoneOf } from "../../core/time.js";
import { canManageAiUsageLimits } from "../../../services/aiUsageLimits.js";
import { applyAltLimit, noteAltLimit, parseAltLimit, readAltLimit, sameAltLimit, showAltLimit } from "./altLimitValue.js";
import { getOrCreateCalendarSetting } from "../../../services/calendarSettings.js";
import {
  applySeasonPermission,
  getSeasonPermissionField,
  SEASON_PERMISSION_LABELS,
} from "../../../services/seasonPermissions.js";
import { isSchoolAiOn, schoolAiSwitch } from "../../../services/schoolAi.js";
import { setSeasonActivated, setSeasonPeriod } from "../../../services/seasonLifecycle.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { particle, quoteWith } from "../../core/particle.js";
import { say, sayJoin } from "../../core/say.js";
import { DATE_RE, wallDateTime, wallLabel, TIME_RE } from "./wallTime.js";
import { activityInsteadOfMiss, pointedActivity } from "./activityTarget.js";
import { originalAmongCopies } from "./copyTitles.js";
import { ACTIVITY_PIN_SETTING } from "./activityPinSetting.js";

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
export const parseSeoulDateTime = (text, edge = "end", at = undefined) => {
  const raw = String(text || "").trim();
  if (NONE_RE.test(raw)) return null;
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]+(\d{1,2}:\d{2}))?$/);
  if (!m || !DATE_RE.test(m[1])) return undefined;
  const time = m[2] ? m[2].padStart(5, "0") : edge === "end" ? "23:59" : "00:00";
  if (!TIME_RE.test(time)) return undefined;
  return wallDateTime(m[1], time, at) || undefined;
};

const showDateTime = (value, at) => (value ? wallLabel(value, at) : "없음");
const onOff = (value) => (value ? "켜짐" : "꺼짐");

/* ---------- 대상 찾기 ---------- */

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "성경 통독" → 띄어쓰기와 상관없이 그 말이 들어 있는 제목을 찾는 정규식 */
const spaced = (word) => [...word].map(escapeRegex).join("\\s*");

/** 이름 찾기 정규식: 띄어쓰기·따옴표 무시, 두 낱말 이상이면 모두 들어 있으면 맞음(차례 무관, 사람은 제목을 줄여 부름). 제출 현황 titlesMatch와 같은 규칙. */
export const titlePattern = (query) => {
  const compact = String(query || "").replace(/[\s「」『』"']+/g, "");
  if (!compact) return null;
  const words = String(query)
    .split(/[\s/·,()[\]「」『』"']+/)
    .map((word) => word.trim())
    .filter((word) => word.length >= 2);
  const whole = spaced(compact);
  if (words.length < 2) return new RegExp(whole, "i");
  return new RegExp(`${whole}|^${words.map((word) => `(?=.*${spaced(word)})`).join("")}`, "i");
};

const boardName = (board) => String(board?.name || board?.title || "보드");
export const activityMissLine = (text, blocked) => `${quoteWith(String(text).slice(0, 60), "와/과")} 이름이 맞는 활동을 ${blocked ? `${blocked}개 찾았지만 이 계정은 바꿀 수 없습니다. 활동은 작성자·보드 관리자·학교 관리자만, 비공개 활동은 작성자만 바꿀 수 있습니다.` : "이 학교에서 찾지 못했습니다(권한 문제가 아님). target에 활동 제목이나 활동 id를 그대로 넣어 다시 찾으세요."}`;

/**
 * 이 사용자가 고칠 수 있는, 이 학교의 활동 후보. 같은 이름이 여럿이면 모두.
 * target은 활동 이름이나 id. "보드이름/활동이름"이면 보드로도 좁힌다.
 */
export const findEditableActivities = async (ctx, target, can = canModifyForm) => {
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
  const named = forms.map((form) => ({ form, board: byId.get(String(form.board)) })).filter(({ board }) => board && (!boardPattern || boardPattern.test(boardName(board))));
  // 이름은 맞는데 권한이 없어 빠진 수(blocked)를 붙인다: 못 찾은 것과 권한 없는 것을 다르게 알리게(#1362).
  if (!named.some(({ form, board }) => can(form, board, ctx.user))) return Object.assign([], { blocked: named.length });
  const rows = named
    .filter(({ form, board }) => can(form, board, ctx.user))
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
    // 원본과 그 복사본(「… (복사)」)만 맞았으면 원본이다. 복사본이 있다는 것은 함께 알린다.
    const split = originalAmongCopies(rows, (row) => row.form?.title);
    if (split) {
      const names = split.copies.slice(0, 3).map((row) => `「${row.form.title}」`).join(", ");
      return [{ ...split.original, note: `이름이 맞는 원본 ${quoteWith(split.original.form.title, "을/를")} 골랐습니다(복사본 ${names}도 있음).` }];
    }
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
 * forbidden은 권한 때문에 못 바꿀 때만 참이다(못 찾은 것을 권한 탓으로 답하지 않게, #1447).
 * @returns {Promise<{ target?: object, candidates?: object[], error?: string, forbidden?: boolean }>}
 */
export const resolveTarget = async (setting, ctx, targetText) => {
  if (setting.target === "self") {
    return { target: { kind: "self", id: String(ctx.user?._id || ""), label: "내 설정" } };
  }
  if (setting.target === "season") {
    const season = await loadSeason(ctx);
    if (!season) return { error: "학기를 찾지 못했습니다." };
    if (!isSchoolManager(ctx.user, season.school)) {
      return { error: "학기 권한은 이 학교의 관리자만 바꿀 수 있습니다. 학교 관리자에게 요청해 주세요.", forbidden: true };
    }
    return { target: { kind: "season", id: String(season._id), label: seasonName(season), season } };
  }
  if (setting.target === "school") {
    const schoolId = ctx.school?._id || ctx.schoolId;
    const school = schoolId ? await School(ctx.academyId).findById(schoolId) : null;
    if (!school) return { error: "학교를 찾지 못했습니다." };
    if (!isSchoolManager(ctx.user, school._id)) {
      return { error: "학교 설정은 이 학교의 관리자만 바꿀 수 있습니다. 학교 관리자에게 요청해 주세요.", forbidden: true };
    }
    return { target: { kind: "school", id: String(school._id), label: String(school.schoolName || "이 학교"), school } };
  }
  if (setting.target === "academy") {
    // 아카데미 하나에 하나뿐인 설정(사용자 일일 Alt 한도). 화면(controllers/academyAiUsageLimits.js)과 같은 사람만.
    if (!canManageAiUsageLimits(ctx.user, ctx.academyId)) {
      return { error: "이 설정은 아카데미 소유자·관리자·학교 관리자만 바꿀 수 있습니다.", forbidden: true };
    }
    const academy = ctx.academyId ? await Academy.findOne({ academyId: ctx.academyId }) : null;
    if (!academy) return { error: "아카데미를 찾지 못했습니다." };
    return { target: { kind: "academy", id: String(academy.academyId), label: "아카데미 전체", academy } };
  }
  if (setting.target === "activity") {
    // 「이 활동」은 화면의 활동이나 내가 최근에 만든 활동으로(#1317), 이름으로 못 찾으면 사용자가 부른 이름·연 화면의 활동 차례로 정하고 카드에 밝힌다(#1447, activityInsteadOfMiss).
    const pointed = await pointedActivity(ctx, targetText);
    if (!pointed.text) return { error: pointed.error || "어느 활동인지 target에 활동 이름을 넣어 주세요(화면에 연 활동도, 최근에 만든 활동도 없음)." };
    const find = (c, text) => findEditableActivities(c, text, setting.canUse); // 고정처럼 내 목록만 바꾸는 설정은 볼 수 있는 활동이면 된다
    let rows = await find(ctx, pointed.text);
    if (!rows.length && !rows.blocked) [rows, pointed.note] = await activityInsteadOfMiss(ctx, pointed.text, find).then((one) => [one.rows, one.note || pointed.note]);
    if (!rows.length) return { error: activityMissLine(pointed.text, rows.blocked), forbidden: Boolean(rows.blocked) };
    if (rows.length > 1) return { candidates: rows.slice(0, 5) };
    return { target: pointed.note ? { ...rows[0], note: sayJoin([pointed.note, rows[0].note].filter(Boolean), " ") } : rows[0] };
  }
  return { error: "대상을 알 수 없는 설정입니다." };
};

/* ---------- 활동 설정 저장 ---------- */

const saveActivity = async (ctx, target, mutate) => {
  const { form, board } = target;
  mutate(form);
  if (form.settings) {
    const periodErr = settleFormPeriod(form.settings);
    if (periodErr) throw Object.assign(new Error(periodErr.message), { userMessage: periodErr.message });
    const wsErr = applyWeekdayScheduleNormalize(form.settings);
    if (wsErr?.error) throw Object.assign(new Error(wsErr.error), { userMessage: wsErr.error });
    // 요일 반복 활동의 필수 회차 수는 기간·복수 응답에 따라 서버가 다시 센다(활동 화면과 같다).
    syncWeekdayRequiredCount(form.settings, zoneOf(ctx));
    const modeErr = validateExclusiveFormModes(form.settings);
    if (modeErr) throw Object.assign(new Error(modeErr), { userMessage: modeErr });
    form.markModified("settings");
  }
  await form.save();
  // 공개·마감이 바뀌면 마감 일정을 화면과 같이 맞춘다. 알림 서비스가 무거워 저장할 때만 불러온다.
  import("../../../services/altFormCalendar.js")
    .then(({ syncFormCalendar }) => syncFormCalendar(ctx.academyId, form, board, ctx.user))
    .catch(() => {});
};

const sameInstant = (a, b) => String(a ? new Date(a).getTime() : "") === String(b ? new Date(b).getTime() : "");

/** 이 값을 넣으면 시작이 마감보다 늦어지는가. 저장할 때 거절될 카드를 만들지 않고, 무엇과 어긋나는지 알린다. */
const periodFits = (key) => (ctx, t, value) => {
  const { openAt, closeAt } = t.form.settings || {};
  if (!settleFormPeriod({ openAt, closeAt, [key]: value })) return "";
  const other = key === "openAt" ? `마감이 ${showDateTime(closeAt, ctx)}` : `시작이 ${showDateTime(openAt, ctx)}`;
  return `이 활동은 지금 ${other}입니다. 이 날짜(${showDateTime(value, ctx)})로 바꾸면 시작이 마감보다 늦어집니다. 사용자가 시작과 마감을 모두 말했으면 activity.period 하나로 함께 바꾸고, 하나만 말했으면 이 사실을 알리고 나머지 날짜를 물으세요.`;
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

// 퀴즈 공개 설정은 settings.quizSettings 안에 있고, 퀴즈 모드인 활동에만 뜻이 있다(활동 화면과 같은 기본값).
const QUIZ_DEFAULTS = { scoreReveal: "immediately", answerReveal: "afterDeadline", showWrongMarks: true };
const quizSetting = (key, extra) => ({
  target: "activity",
  area: "활동",
  read: (ctx, t) => t.form.settings?.quizSettings?.[key] ?? QUIZ_DEFAULTS[key],
  check: (ctx, t) =>
    t.form.settings?.quizMode ? "" : `${t.label}${particle(t.label, "은/는")} 퀴즈 모드인 활동이 아니라서 정답·점수 공개 설정이 쓰이지 않습니다.`,
  apply: (ctx, t, value) =>
    saveActivity(ctx, t, (form) => {
      if (!form.settings) form.settings = {};
      form.settings.quizSettings = { ...QUIZ_DEFAULTS, ...(form.settings.quizSettings?.toObject?.() ?? form.settings.quizSettings ?? {}), [key]: value };
    }),
  refresh: "boards",
  ...extra,
});

const REVEAL_LABELS = { immediately: "제출하면 바로 공개", afterDeadline: "마감 뒤 공개", never: "공개 안 함" };
const revealValue = {
  valueHint: "바로, 마감 뒤, 공개 안 함 중 하나",
  choices: Object.keys(REVEAL_LABELS), // 정해진 보기(lib/settingJudgeFacts.js)
  parse: (text) => {
    const t = String(text).replace(/\s+/g, "");
    if (/^(immediately|바로|즉시|제출하면바로|제출즉시|제출하자마자|바로공개|즉시공개|항상)/.test(t)) return { value: "immediately" };
    if (/^(afterDeadline|마감)/i.test(t)) return { value: "afterDeadline" };
    if (/^(never|안|공개안|비공개|숨김|숨기|보이지않|끄기|꺼|없음)/i.test(t)) return { value: "never" };
    return { error: "바로, 마감 뒤, 공개 안 함 중 하나로 알려 주세요." };
  },
  show: (value) => REVEAL_LABELS[value] || "알 수 없음",
};

const SCORE_REVEAL_LABELS = { ...REVEAL_LABELS, afterGrading: "채점이 끝나면 공개" };
/** 점수에는 「채점 뒤」가 하나 더 있다(주관식을 직접 채점하는 퀴즈). */
const scoreRevealValue = {
  valueHint: "바로, 채점 뒤, 마감 뒤, 공개 안 함 중 하나",
  choices: Object.keys(SCORE_REVEAL_LABELS),
  parse: (text) => (["afterGrading", "채점"].some((word) => String(text).trim().startsWith(word)) ? { value: "afterGrading" } : revealValue.parse(text)),
  show: (value) => SCORE_REVEAL_LABELS[value] || "알 수 없음",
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
  // 2026-12-12 #781: "학생 한 명 수업에 추가해 줘"가 학기 전체 학생 수강신청 권한을 여는 카드가 됐다.
  // 카드가 범위(이번 학기 그 역할 전원)를 스스로 말하고, 한 수업에 넣는 일은 수업 초대라는 것을 적는다.
  note: (ctx, t) => {
    const n = (t.season[getSeasonPermissionField(type)]?.exceptions || []).length;
    const scope = `이번 학기 모든 ${role === "teacher" ? "교사" : "학생"}에게 적용됩니다.`;
    const hint =
      type === "enrollment"
        ? role === "student"
          ? " 학생이 스스로 수강신청하게 하는 설정이라, 한 학생을 한 수업에 넣는 일은 수업의 수강생 초대로 합니다."
          : " 교사가 자기 수업에 수강생을 초대하려면 이 권한이 열려 있어야 합니다."
        : "";
    return sayJoin([scope, hint, n ? ` ${say("say.note.permExceptions", { n }).text}` : ""]);
  },
  apply: (ctx, t, value) =>
    applySeasonPermission(ctx.academyId, t.season, getSeasonPermissionField(type), { [role]: value }),
  refresh: "season",
});

/* ---------- 학교 관리 ---------- */

const saveSchool = async (school, path, value) => {
  school.set(path, value);
  school.markModified(path.split(".")[0]);
  await school.save();
};

const schoolSwitch = (id, path, label, aliases, note) => ({
  id,
  label,
  area: "학교",
  target: "school",
  aliases,
  ...booleanValue,
  read: (ctx, t) => t.school.get(path) !== false,
  apply: (ctx, t, value) => saveSchool(t.school, path, value),
  ...(note ? { note: () => note } : {}),
  refresh: "school",
});

/** 꺼져 있는 것이 기본인 학교 설정(보드 만들기 권한, 보드 알림). */
const schoolFlag = (id, path, label, aliases) => ({
  id,
  label,
  area: "학교",
  target: "school",
  aliases,
  ...booleanValue,
  read: (ctx, t) => t.school.get(path) === true,
  apply: (ctx, t, value) => saveSchool(t.school, path, value),
  refresh: "school",
});

const DATE_ONLY = (text) => {
  const raw = String(text || "").trim();
  return DATE_RE.test(raw) ? raw : null;
};

const seasonPeriodSetting = (edge) => ({
  id: `season.period.${edge}`,
  label: edge === "start" ? "학기 시작일" : "학기 종료일",
  area: "학기",
  target: "season",
  aliases:
    edge === "start"
      ? ["학기시작", "개강", "시작일", "기간", "학기기간"]
      : ["학기종료", "종강", "종료일", "끝나는날", "기간", "학기기간"],
  valueHint: "YYYY-MM-DD",
  parse: (text) => {
    const v = DATE_ONLY(text);
    return v ? { value: v } : { error: "날짜는 2027-01-30처럼 알려 주세요." };
  },
  show: (v) => v || "없음",
  read: (ctx, t) => t.season.period?.[edge] || "",
  apply: (ctx, t, value) => {
    const period = { start: t.season.period?.start, end: t.season.period?.end, [edge]: value };
    if (period.start && period.end && period.start > period.end) {
      const message = "학기 시작일이 종료일보다 늦을 수 없습니다.";
      throw Object.assign(new Error(message), { userMessage: message });
    }
    return setSeasonPeriod(ctx.academyId, t.season, period);
  },
  note: () => "이 학기의 모든 등록에도 같은 기간을 씁니다.",
  refresh: "season",
});

const SCHOOL_SETTINGS = [
  schoolSwitch("school.chatEnabled", "chatEnabled", "학교 채팅 기능", ["채팅", "채팅기능", "메신저"], "끄면 이 학교에서 채팅을 쓸 수 없습니다."),
  schoolSwitch("school.boardEnabled", "boardEnabled", "학교 보드 기능", ["보드기능", "보드사용"], "끄면 이 학교에서 보드를 쓸 수 없습니다."),
  {
    ...schoolSwitch("school.aiEnabled", "aiEnabled", "학교 AI 기능", ["AI기능", "AI사용", "인공지능", "알터", "AI켜기", "AI끄기", "Alter사용"]),
    read: (ctx, t) => isSchoolAiOn(ctx.academyId, t.school),
    apply: async (ctx, t, value) => {
      t.school.set(schoolAiSwitch(value));
      await t.school.save();
    },
    note: (ctx, t, value) => (value ? "" : "끄면 이 학교에서 Alter를 쓸 수 없습니다(지금 이 대화도 포함)."),
  },
  schoolSwitch("school.goalsEnabled", "goalsEnabled", "학교 목표 기능", ["목표기능", "목표사용", "학교목표"]),
  schoolFlag("school.boardCreation.teacher", "boardCreationPermission.teacher", "보드 만들기 권한(교사)", ["보드만들기", "보드생성", "보드개설", "교사"]),
  schoolFlag("school.boardCreation.student", "boardCreationPermission.student", "보드 만들기 권한(학생)", ["보드만들기", "보드생성", "보드개설", "학생"]),
  schoolFlag("school.boardNotify.newPost", "boardNotificationEvents.newPost", "보드 새 글 알림", ["새글알림", "게시글알림", "보드알림"]),
  schoolFlag("school.boardNotify.boardInvitation", "boardNotificationEvents.boardInvitation", "보드 초대 알림", ["초대알림", "보드초대", "보드알림"]),
  schoolFlag("school.boardNotify.approvalRequest", "boardNotificationEvents.altFormApprovalRequest", "결재 요청 알림", ["결재요청", "결재알림", "보드알림"]),
  schoolFlag("school.boardNotify.approvalResult", "boardNotificationEvents.altFormApprovalResult", "결재 결과 알림", ["결재결과", "결재알림", "보드알림"]),
  schoolFlag("school.boardNotify.formDeadlineCalendar", "boardNotificationEvents.formDeadlineCalendar", "활동 마감을 일정에 넣기", ["마감일정", "마감캘린더", "마감을일정", "보드알림"]),
  {
    id: "season.activated",
    label: "학기 활성화",
    area: "학기",
    target: "season",
    aliases: ["학기활성", "학기열기", "학기닫기", "비활성", "활성화"],
    valueHint: "활성 또는 비활성",
    parse: (text) => {
      const raw = String(text || "").replace(/\s+/g, "");
      if (/^(활성|활성화|켜기|열기|on|true)$/i.test(raw)) return { value: true };
      if (/^(비활성|비활성화|끄기|닫기|off|false)$/i.test(raw)) return { value: false };
      return { error: "활성 또는 비활성으로 알려 주세요." };
    },
    show: (v) => (v ? "활성" : "비활성"),
    read: (ctx, t) => Boolean(t.season.isActivated),
    note: (ctx, t, value) =>
      value
        ? "이 학기의 모든 등록이 활성화됩니다."
        : "비활성이 되면 이 학기의 모든 등록이 비활성화되어 교사·학생이 이 학기를 쓰지 못합니다.",
    apply: (ctx, t, value) => setSeasonActivated(ctx.academyId, t.season, value),
    refresh: "season",
  },
  seasonPeriodSetting("start"),
  seasonPeriodSetting("end"),
];

/* ---------- 아카데미 AI 사용 한도(#966) ---------- */

/** 숫자 뒤의 단위를 뗀다: 「교사 100 Alt/일, 학생 30알트」 → 「교사 100, 학생 30」 */
const dropAltUnit = (text) => String(text ?? "").replace(/(\d)\s*(?:alt|알트)?(?:\s*\/?\s*(?:일|하루))?(?=\s*(?:[,·/]|$))/gi, "$1");

/**
 * 사용자 일일 Alt 한도. 화면 위치: 학교 관리 > AI 탭의 '사용자 일일 Alt 한도'(켜기와 역할별 숫자).
 * 값은 아카데미에 하나라 어느 학교에서 바꿔도 아카데미 모든 사용자에게 적용된다.
 * 숫자 하나는 관리자·교사·학생 모두의 값이고, 역할을 적으면 그 역할만 바꾼다(altLimitValue.js).
 * 숫자를 주면 한도 사용도 켠다(꺼져 있으면 숫자만 바꿔서는 아무 효과가 없다).
 */
const AI_USAGE_LIMIT_SETTING = {
  id: "academy.aiDailyUserAlts",
  label: "사용자 일일 Alt 한도",
  area: "AI",
  target: "academy",
  where: "학교 관리 > AI 탭의 '사용자 일일 Alt 한도'",
  aliases: ["일일Alt", "Alt한도", "일일한도", "AI한도", "사용량한도", "사용자별한도", "사용한도", "AI사용량"],
  valueHint: "1인당 하루 Alt 수(예: 12000), 역할별(예: 관리자 200, 교사 100, 학생 30) 또는 끄기",
  parse: (text) => parseAltLimit(dropAltUnit(text), parseBoolean(String(text ?? "").trim()) === false || NONE_RE.test(String(text ?? "").trim())),
  show: showAltLimit,
  read: (ctx, t) => readAltLimit(t.academy),
  same: sameAltLimit,
  note: (ctx, t, value) => noteAltLimit(t.academy, value),
  apply: (ctx, t, value) => applyAltLimit(t.academy, value),
  refresh: "",
};

/* ---------- 일정 화면의 캘린더 종류(#770) ---------- */

/** 일정 화면 ⚙ → 캘린더 탭의 기본 캘린더(frontend CalendarTab systemCategories와 같은 키). */
export const CALENDAR_CATEGORIES = [
  { key: "schoolCalendar", label: "학교 캘린더", word: /학교/ },
  { key: "personalCalendar", label: "개인 캘린더", word: /개인/ },
  { key: "enrollments", label: "수강 수업", word: /수강/ },
  { key: "mentorings", label: "담당 수업", word: /담당|가르치/ },
  { key: "memos", label: "메모", word: /메모/ },
];

const ALL_CATEGORIES_RE = /^(모두|전부|전체|다|모든\s*캘린더|모든\s*종류)(\s*보이기|\s*보이게)?$/;
const EXCEPT_RE = /빼고|제외|말고|숨기|숨겨|끄|꺼|안\s*보/;

/** "수강,담당" "수업만" "메모 빼고" "모두" → 보일 종류 키 목록. */
export function parseShownCategories(text) {
  const raw = String(text || "").trim();
  if (ALL_CATEGORIES_RE.test(raw.replace(/\s+/g, " "))) return { value: CALENDAR_CATEGORIES.map((c) => c.key) };
  const named = new Set(CALENDAR_CATEGORIES.filter((c) => c.word.test(raw)).map((c) => c.key));
  // "수업"만 말하면 수강 수업과 담당 수업 둘 다(어느 쪽인지 말하지 않았다).
  if (/수업/.test(raw) && !named.has("enrollments") && !named.has("mentorings")) {
    named.add("enrollments");
    named.add("mentorings");
  }
  if (!named.size) return { error: "보일 캘린더 종류를 알아듣지 못했습니다. 예: 수강,담당 / 학교,개인 / 모두 / 메모 빼고" };
  const value = EXCEPT_RE.test(raw)
    ? CALENDAR_CATEGORIES.map((c) => c.key).filter((k) => !named.has(k))
    : CALENDAR_CATEGORIES.map((c) => c.key).filter((k) => named.has(k));
  if (!value.length) return { error: "모든 종류를 숨길 수는 없습니다. 하나 이상은 보이게 해 주세요." };
  return { value };
}

export const showCategories = (v) => {
  const shown = CALENDAR_CATEGORIES.filter((c) => (v || []).includes(c.key));
  if (shown.length === CALENDAR_CATEGORIES.length) return "모두 보임";
  const hidden = CALENDAR_CATEGORIES.filter((c) => !(v || []).includes(c.key));
  return `${shown.map((c) => c.label).join(", ")}만 보임(숨김: ${hidden.map((c) => c.label).join(", ")})`;
};

/* ---------- 카탈로그 ---------- */

export const SETTINGS = [
  {
    id: "calendar.visibleDays",
    label: "일정 주간 보기 표시 요일",
    area: "일정",
    target: "self",
    // 사람은 "주말 안 보이게", "토요일 빼고"처럼 이름 대신 요일 말로 부른다. 낱말 하나로도 찾게 둔다.
    aliases: ["표시요일", "주간표시", "주간보기", "요일", "평일만", "주말숨기기", "캘린더요일", "주말", "토요일", "일요일", "평일"],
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
    // "아침 8시부터 보이게"처럼 시각 + "부터 보이게"로 부른다.
    aliases: ["기준시각", "기준시간", "시작시각", "처음보이는시간", "처음보이는시각", "스크롤", "시부터보이", "시부터보여", "시부터나오"],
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
    // 일정 화면 ⚙ → 캘린더 탭의 기본 캘린더 체크(#770). 예전에는 브라우저에만 있어 Alter가 "찾지 못했다"고 했다.
    id: "calendar.shownCategories",
    label: "일정 화면에 보일 캘린더 종류(학교·개인·수강 수업·담당 수업·메모)",
    area: "일정",
    target: "self",
    aliases: ["캘린더필터", "일정필터", "캘린더종류", "일정종류", "보일캘린더", "보이는캘린더", "수업만", "수업일정만", "학교일정만", "개인일정만", "메모숨기", "메모안보", "학교캘린더", "개인캘린더", "수강수업", "담당수업"],
    valueHint: "보일 종류 목록(학교·개인·수강·담당·메모, 예: 수강,담당 / 모두 / 메모 빼고)",
    parse: parseShownCategories,
    show: showCategories,
    same: (a, b) => [...(a || [])].sort().join() === [...(b || [])].sort().join(),
    read: async (ctx) => {
      const hidden = (await getOrCreateCalendarSetting(ctx.academyId, ctx.user)).hiddenCalendars || [];
      return CALENDAR_CATEGORIES.map((c) => c.key).filter((k) => !hidden.includes(k));
    },
    apply: async (ctx, t, value) => {
      const setting = await getOrCreateCalendarSetting(ctx.academyId, ctx.user);
      // 직접 만든 캘린더(custom_)의 숨김은 그대로 둔다.
      const custom = (setting.hiddenCalendars || []).filter((k) => k.startsWith("custom_"));
      setting.hiddenCalendars = [...CALENDAR_CATEGORIES.map((c) => c.key).filter((k) => !value.includes(k)), ...custom];
      await setting.save();
    },
    note: () => "직접 만든 캘린더의 보이기는 그대로 둡니다. 일정 화면 ⚙ → 캘린더 탭에서도 바꿀 수 있습니다.",
    refresh: "calendarSettings",
  },
  {
    id: "activity.visibility",
    label: "활동 공개 여부",
    area: "활동",
    target: "activity",
    aliases: ["공개", "비공개", "숨기기", "감추기", "보이기", "게시"],
    valueHint: "공개 또는 비공개",
    choices: ["public", "private"],
    parse: (text) => {
      const raw = String(text || "").replace(/\s+/g, "");
      // 「공개 상태로」「공개로 전환」처럼 말해도 알아듣는다(#1447). 비공개를 먼저 본다(「공개」가 들어 있음).
      if (/(비공개|private|숨기|숨김|감추|공개안|공개하지|공개말)/i.test(raw)) return { value: "private" };
      if (/(공개|public|게시|보이)/i.test(raw)) return { value: "public" };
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
    parse: (text, at) => {
      const v = parseSeoulDateTime(text, "end", at);
      return v === undefined ? { error: "마감은 2026-12-20 18:00처럼 알려 주세요." } : { value: v };
    },
    show: showDateTime,
    same: sameInstant,
    fits: periodFits("closeAt"),
  }),
  activitySetting("openAt", {
    id: "activity.openAt",
    label: "활동 시작(공개) 시각",
    aliases: ["시작", "시작일", "여는시각", "오픈", "열리는시각"],
    valueHint: "YYYY-MM-DD HH:mm(날짜만 주면 그날 00:00) 또는 없음",
    parse: (text, at) => {
      const v = parseSeoulDateTime(text, "start", at);
      return v === undefined ? { error: "시작은 2026-12-14 09:00처럼 알려 주세요." } : { value: v };
    },
    show: showDateTime,
    same: sameInstant,
    fits: periodFits("openAt"),
  }),
  // 시작과 마감을 함께 옮기는 말. 하나씩 바꾸면 옮기는 사이에 기간이 뒤집혀 카드를 만들 수 없다.
  {
    ...activitySetting("closeAt", {}),
    id: "activity.period",
    label: "활동 기간",
    aliases: ["활동기간", "응답기간", "제출기간"],
    valueHint: "시작 ~ 마감(2026-12-14 09:00 ~ 2026-12-20 18:00, 한쪽이 없으면 「없음」)",
    parse: (text, at) => {
      const [from, to, ...rest] = String(text || "").split("~");
      const openAt = parseSeoulDateTime(from, "start", at);
      const closeAt = parseSeoulDateTime(to, "end", at);
      if (to === undefined || rest.length || openAt === undefined || closeAt === undefined) return { error: "활동 기간은 2026-12-14 09:00 ~ 2026-12-20 18:00처럼 알려 주세요." };
      const order = settleFormPeriod({ openAt, closeAt });
      return order ? { error: `${order.message} 어느 날짜가 맞는지 물으세요.` } : { value: { openAt, closeAt } };
    },
    show: (value, at) => `${showDateTime(value?.openAt, at)} ~ ${showDateTime(value?.closeAt, at)}`,
    read: (ctx, t) => ({ openAt: t.form.settings?.openAt ?? null, closeAt: t.form.settings?.closeAt ?? null }),
    same: (a, b) => sameInstant(a?.openAt, b?.openAt) && sameInstant(a?.closeAt, b?.closeAt),
    apply: (ctx, t, value) =>
      saveActivity(ctx, t, (form) => {
        if (!form.settings) form.settings = {};
        Object.assign(form.settings, value);
      }),
  },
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
  quizSetting("answerReveal", {
    id: "activity.answerReveal",
    label: "퀴즈 정답 공개",
    aliases: ["정답공개", "정답보기", "답공개", "정답보여", "정답을보여", "정답", "퀴즈"],
    ...revealValue,
  }),
  quizSetting("scoreReveal", {
    id: "activity.scoreReveal",
    label: "퀴즈 점수 공개",
    aliases: ["점수공개", "점수보기", "점수보여", "점수를보여", "점수", "퀴즈"],
    ...scoreRevealValue,
  }),
  quizSetting("showWrongMarks", {
    id: "activity.showWrongMarks",
    label: "퀴즈 틀린 문항 표시",
    aliases: ["틀린표시", "오답표시", "틀린문항", "틀린문제", "채점표시", "퀴즈"],
    ...booleanValue,
  }),
  ...["evaluation", "syllabus", "enrollment"].flatMap((type) => ["teacher", "student"].map((role) => seasonPermissionSetting(type, role))),
  ...SCHOOL_SETTINGS,
  AI_USAGE_LIMIT_SETTING,
  { ...ACTIVITY_PIN_SETTING, ...booleanValue },
];

export const getSetting = (id) => SETTINGS.find((s) => s.id === id) || null;

/**
 * 요청 말로 설정을 고른다. 이름·별칭이 말에 들어 있는 만큼 점수를 준다.
 * 아무것도 맞지 않으면 빈 배열(그러면 도구가 전체 목록을 보여 준다).
 */
/**
 * 학교 설정 중 보드마다 따로 있는 것(보드 채팅·보드 알림). 보드 쪽은 manage_board edit가 바꾼다.
 * 2026-12-12 햇살중 측정: 보드 화면에서 "이 보드 채팅은 안 쓰니까 꺼 줘"가 학교 채팅 기능(학교 전체)을 끄는 카드가 됐다.
 * 이름이 같은 두 설정 중 어느 쪽인지는 모델이 아니라 여기서 정한다: 말에 "학교"가 없고 보드를 말했거나 보드 화면이면 보드 쪽이다.
 */
const BOARD_TWINS = {
  "school.chatEnabled": { label: "보드 채팅", arg: "chat" },
  "school.boardNotify.newPost": { label: "새 글 알림", arg: "notify.newPost" },
  "school.boardNotify.boardInvitation": { label: "보드 초대 알림", arg: "notify.invitation" },
  "school.boardNotify.approvalRequest": { label: "승인·회람 알림", arg: "notify.approvalRequest" },
  "school.boardNotify.approvalResult": { label: "승인 결과 알림", arg: "notify.approvalResult" },
  "school.boardNotify.formDeadlineCalendar": { label: "활동 마감 일정 등록", arg: "notify.deadlineCalendar" },
};
const SAYS_SCHOOL = /학교\s*(전체|전부|모든|채팅|알림|설정|기능|에서|의)|전체\s*학교|모든\s*보드|보드\s*전체|전교/;

export const boardTwinOf = (id) => BOARD_TWINS[id] || null;

/** 이번 말이 한 보드의 설정을 뜻하는가(학교 전체가 아니라). */
export const boardScoped = (ctx = {}) => {
  const text = String(ctx.userMessage || "");
  if (SAYS_SCHOOL.test(text)) return false;
  return /보드/.test(text) || Boolean(ctx.pageContext?.boardId);
};

/** 보드 쪽으로 돌리는 한 줄(도구 결과에 싣는 사실). */
export const boardTwinLine = (setting) => {
  const twin = boardTwinOf(setting?.id);
  if (!twin) return "";
  return `${quoteWith(twin.label, "은/는")} 보드마다 따로 있는 설정이라 학교 설정(${setting.label}, 학교 전체)이 아니라 manage_board edit에서 ${twin.arg} 값을 바꿉니다. 학교 전체를 바꾸는 것은 사용자가 학교 설정이라고 말했을 때만입니다.`;
};

export const matchSettings = (query, limit = 6) => {
  const compact = String(query || "").replace(/\s+/g, "");
  if (!compact) return [];
  return SETTINGS.map((s) => {
    const words = [s.label.replace(/\s+|\(.*?\)/g, ""), ...(s.aliases || [])];
    // 이름이 여러 낱말이면 낱말 사이에 조사가 끼어도 맞는다(「상단 고정」 ↔ 「상단에 고정해」·「상단 고정을 풀어」, #1970).
    const parts = s.label.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter((w) => w.length >= 2);
    const named = Math.max(words.reduce((n, w) => (w && compact.includes(w.replace(/\s+/g, "")) ? n + w.length : n), 0), parts.length >= 2 && parts.every((w) => compact.includes(w)) ? parts.join("").length : 0);
    // "학기"·"활동" 같은 영역 말은 그 영역 설정 모두에 맞으므로, 이름·별칭이 맞은 설정 사이의 순서만 돕는다.
    return { s, score: named > 0 && compact.includes(s.area) ? named + 1 : named };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((r) => r.s);
};

/** 같은 값인가. 설정마다 비교법이 다르면 same을 둔다. */
export const sameValue = (setting, a, b) =>
  typeof setting.same === "function" ? setting.same(a, b) : JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
