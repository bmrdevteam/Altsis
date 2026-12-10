/**
 * 이 학기의 권한(평가·수업 개설·수강신청)을 교사·학생별로 열거나 닫는다("이번 학기 평가 권한 열어 줘").
 * 학기 설정 화면과 같이 그 학교의 관리자만 바꿀 수 있고, 확인 카드를 누른 뒤에 저장한다.
 * 예외로 따로 지정한 사람은 화면과 같이 그대로 둔다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { Season } from "../../../models/index.js";
import {
  applySeasonPermission,
  getSeasonPermissionField,
  SEASON_PERMISSION_LABELS,
} from "../../../services/seasonPermissions.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { defineTool } from "../defineTool.js";

const ROLE_LABEL = { teacher: "교사", student: "학생" };
const DENIED = "학기 권한은 이 학교의 관리자만 바꿀 수 있습니다. 학교 관리자에게 요청해 주세요.";

const seasonLabel = (season) => [season?.year, season?.term].filter(Boolean).join(" ") || "이번 학기";

const loadSeason = async (ctx) => {
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  if (!/^[a-f0-9]{24}$/.test(seasonId)) return null;
  return Season(ctx.academyId).findById(seasonId);
};

/** 바뀌는 역할만 "교사 닫힘 → 열림"처럼 적는다. 바뀌는 것이 없으면 빈 배열. */
export const permissionChanges = (current = {}, data = {}) =>
  ["teacher", "student"]
    .filter((role) => typeof data[role] === "boolean" && Boolean(current[role]) !== data[role])
    .map((role) => `${ROLE_LABEL[role]} ${current[role] ? "열림" : "닫힘"} → ${data[role] ? "열림" : "닫힘"}`);

const pinOf = (current = {}) => `${current.teacher ? 1 : 0}${current.student ? 1 : 0}`;

export default defineTool({
  name: "set_season_permission",
  label: "학기 권한",
  description:
    "이번 학기의 평가(evaluation)·수업 개설(syllabus)·수강신청(enrollment) 권한을 교사·학생별로 열거나 닫습니다. 학교 관리자만 쓸 수 있고, 확인 카드를 누르면 저장합니다.",
  input: z
    .object({
      type: z.enum(["evaluation", "syllabus", "enrollment"]),
      teacher: z.boolean().optional(),
      student: z.boolean().optional(),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager"],
    costTier: "low",
  },
  promptHints: [
    "학기 권한(평가·수업 개설·수강신청)을 열거나 닫아 달라면 set_season_permission. 누구(교사/학생)에게인지 말이 없으면 ask_user로 묻습니다. 평가 권한은 보통 교사입니다.",
  ],
  include: () => true,
  async propose(ctx, data) {
    if (typeof data.teacher !== "boolean" && typeof data.student !== "boolean") {
      return { error: "INVALID_INPUT", summary: "교사(teacher)나 학생(student) 중 누구의 권한인지 정해야 합니다." };
    }
    const season = await loadSeason(ctx);
    if (!season) return { error: "NOT_FOUND", summary: "학기를 찾지 못했습니다." };
    if (!isSchoolManager(ctx.user, season.school)) return { error: "FORBIDDEN", summary: DENIED };
    const field = getSeasonPermissionField(data.type);
    const current = season[field] || {};
    const changes = permissionChanges(current, data);
    const label = SEASON_PERMISSION_LABELS[data.type];
    if (!changes.length) {
      return { error: "INVALID_INPUT", summary: `${seasonLabel(season)} ${label} 권한은 이미 그렇게 되어 있습니다.` };
    }
    const exceptions = (current.exceptions || []).length;
    const keep = exceptions ? ` 예외로 따로 지정한 ${exceptions}명은 그대로 둡니다.` : "";
    return {
      summary: `${seasonLabel(season)} ${label} 권한을 바꿉니다: ${changes.join(", ")}.${keep}`,
      pin: `${season._id}:${pinOf(current)}`,
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const season = await loadSeason(ctx);
    if (!season) throw new AlterError("NOT_FOUND", 404, "학기를 찾지 못했습니다.");
    if (!isSchoolManager(ctx.user, season.school)) throw new AlterError("FORBIDDEN", 403, DENIED);
    const field = getSeasonPermissionField(data.type);
    const [pinnedSeason, pinnedState] = String(pin || "").split(":");
    if (pin && (pinnedSeason !== String(season._id) || pinnedState !== pinOf(season[field]))) {
      throw new AlterError("INVALID_INPUT", 409, "카드를 만든 뒤 학기 권한이 바뀌었습니다. 다시 요청해 주세요.");
    }
    const changes = permissionChanges(season[field] || {}, data);
    await applySeasonPermission(ctx.academyId, season, field, {
      ...(typeof data.teacher === "boolean" ? { teacher: data.teacher } : {}),
      ...(typeof data.student === "boolean" ? { student: data.student } : {}),
    });
    return {
      summary: `${seasonLabel(season)} ${SEASON_PERMISSION_LABELS[data.type]} 권한을 바꿨습니다: ${changes.join(", ") || "변경 없음"}.`,
      refresh: "season",
    };
  },
});
