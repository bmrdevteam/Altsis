/**
 * 학기 준비 상태 읽기(관리자): 기간·교과목·강의실·사용자 등록·학기 양식·권한·개설 수업을 한 번에 보고
 * 빠진 것(gaps)을 코드가 셈해 낸다. 「다음 학기 준비 다 됐어?」「교과목 몇 개 들어가 있어?」에 쓴다.
 */

import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { canManageSeason, canManageSeasons } from "../../policy/seasonAccess.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { loadSchoolSeasons, loadSeasonRoster, pickSeason, seasonAdminPath, seasonLabel, seasonSetupFacts } from "../lib/seasonSetup.js";
import { targetAsk } from "../lib/targets.js";
import { withMustSay } from "../../core/counts.js";

/** 저장된 학기 한 줄씩: 「2027 1학기(비활성, 2027-03-01~2027-08-20)」. 시작일 순. */
export const savedSeasonLines = (seasons = []) =>
  [...seasons]
    .sort((a, b) => String(a?.period?.start || "9999").localeCompare(String(b?.period?.start || "9999")))
    .map((season) => {
      const start = String(season?.period?.start || "").slice(0, 10);
      const end = String(season?.period?.end || "").slice(0, 10);
      const range = start || end ? `, ${start || "?"}~${end || "?"}` : "";
      return `${seasonLabel(season)}(${season?.isActivated ? "활성" : "비활성"}${range})`;
    });

const NOT_MANAGER = "학기 설정은 학교 관리자만 볼 수 있습니다. 이 계정으로는 학기 준비 상태를 읽지 않았습니다.";

export default defineTool({
  name: "get_season_setup", mcp: "read", studentData: false,
  label: "학기 준비 상태",
  activity: "학기 준비 상태 읽는 중",
  description:
    "학기 하나의 준비 상태(기간, 교과목·강의실 수, 교사·학생 등록 수와 학년·반 빈 칸, 시간표·강의계획서 양식, 평가 항목, 권한, 개설 수업 수)와 빠진 것 목록을 읽습니다. 이 학교에 저장된 학기 목록(seasons, 비활성 포함)도 함께 돌려줍니다. 학교 관리자만.",
  input: z
    .object({
      semester: z.string().trim().max(60).optional().describe("학기 이름(예: 2027학년도 1학기), 「다음 학기」, 또는 id. 비우면 지금 학기"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: [
    "학기 준비 상태·빠진 것(교과목·강의실·등록·학기 양식·기간): get_season_setup. gaps에 없는 것을 빠졌다고 하지 마세요.",
    "학기가 만들어졌는지·있는지는 화면 표가 아니라 get_season_setup의 seasons(저장된 목록)로 답하세요.",
  ],
  include: (deps = {}) => wantsBoardWork(deps, "adminSetup"),
  async handler(ctx, args = {}) {
    if (!canManageSeasons(ctx.user)) return { summary: NOT_MANAGER, error: NOT_MANAGER };
    const seasons = (await loadSchoolSeasons(ctx)).filter((season) => canManageSeason(ctx.user, season));
    if (!seasons.length) return { summary: "이 학교에서 볼 수 있는 학기가 없습니다.", seasons: [] };
    // 화면 표는 새로 읽기 전이면 옛 목록일 수 있다(#904). 「만들어졌어?」는 저장된 목록으로 답하게 늘 함께 낸다.
    const stored = savedSeasonLines(seasons);
    const storedLine = `이 학교에 저장된 학기 ${stored.length}개: ${stored.join(", ")}.`;
    const picked = pickSeason(seasons, args.semester || "", String(ctx.season?._id || ctx.seasonId || ""));
    if (picked.error) {
      const ask = targetAsk(ctx, picked);
      return { summary: `${picked.error} ${storedLine}`, seasons: stored, ...(ask ? { ask } : {}) };
    }
    const season = picked.row;
    const roster = await loadSeasonRoster(ctx, season._id);
    const setup = seasonSetupFacts(season, roster);
    const gapLine = setup.gaps.length ? `빠진 것 ${setup.gaps.length}가지: ${setup.gaps.join(" ")}` : "빠진 것 없음.";
    const { gapFacts, ...shown } = setup;
    return {
      summary: readLine(`${setup.season.label} 준비 상태. ${gapLine} ${storedLine}`, "read.seasonSetup", { season: setup.season.label }),
      ...shown,
      seasons: stored,
      ...withMustSay(gapFacts),
      links: [{ kind: "page", title: "학교 관리 「학기」 탭", path: seasonAdminPath(season.school) }],
    };
  },
});
