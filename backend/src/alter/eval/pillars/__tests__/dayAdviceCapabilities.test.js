import * as advice from "../../../core/adviceContract.js";
import { DAY_SECTIONS } from "../../../tools/defs/getMyDay.tool.js";
import { getTool } from "../../../tools/registry.js";
import { DAY_ADVICE_JOBS, dayAdviceCoverage } from "../dayAdviceCapabilities.js";

const probe = {
  hasTool: (name) => Boolean(getTool(name)),
  sections: DAY_SECTIONS,
  hasContract: (name) => typeof advice[name] === "function",
};

// 2026-12-12 이 PR 전 get_my_day가 돌려주던 부분(리마인더·받은 것·마감·겹침·빈 시간·바쁜 날 없음).
const BEFORE_SECTIONS = ["schedule", "mine", "waiting", "evaluationGaps", "ahead", "links", "firstStep"];

describe("하루 정리·조언 일 목록", () => {
  test("적어 둔 길(도구·부분·계약)은 모두 실제로 있다", () => {
    expect(dayAdviceCoverage(probe).errors).toEqual([]);
  });

  test("id는 겹치지 않는다", () => {
    const ids = DAY_ADVICE_JOBS.map((job) => job.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("끝까지 하는 일: 13/26 → 22/26(수업 준비 차례 classPrep 포함)", () => {
    const before = dayAdviceCoverage({ ...probe, sections: BEFORE_SECTIONS });
    const after = dayAdviceCoverage(probe);
    expect(`${before.done}/${before.total}`).toBe("13/26");
    expect(`${after.done}/${after.total}`).toBe("22/26");
    expect(after.byArea.flatMap((area) => area.missing)).toEqual(["brief.lessonPrep", "brief.google", "brief.student", "advise.deepTalk"]);
  });
});
