/**
 * 학기 강의실·교과목 지우기·이름 바꾸기(#1159 P1 10): 화면처럼 목록 전체를 저장하고, 그 강의실·교과목을 쓰는 수업 수를 카드에 적는다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import manageSeason from "../defs/manageSeason.tool.js";

const manager = { _id: "u1", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const NOW = {
  _id: "n".repeat(24),
  school: "s1",
  year: "2026학년도",
  term: "2학기",
  period: { start: "2026-08-20", end: "2027-01-10" },
  isActivated: true,
  classrooms: ["301호", "302호", "과학실"],
  subjects: { label: ["교과", "과목"], data: [["국어", "공통국어"], ["수학", "공통수학"], ["과학", "통합과학"]] },
  updatedAt: new Date("2026-12-01T00:00:00Z"),
};
const COURSES = [
  { classTitle: "물리 실험", classroom: "과학실", subject: ["과학", "통합과학"] },
  { classTitle: "국어 A", classroom: "301호", subject: ["국어", "공통국어"] },
];

const setup = () => {
  const calls = [];
  const ok = (name) => async (req, res) => (calls.push([name, req.body]), res.status(200).send({}));
  const ctx = {
    user: manager,
    academyId: "acad",
    season: { _id: NOW._id },
    userMessage: "",
    pageContext: {},
    deps: {
      loadSeasons: async () => [NOW],
      loadSeasonCourseUse: async () => COURSES,
      seasonControllers: { updateClassrooms: ok("classrooms"), updateSubjects: ok("subjects") },
    },
  };
  return { ctx, calls };
};

describe("학기 강의실·교과목 지우기·이름 바꾸기", () => {
  test("강의실 지우기: 남는 목록 전체를 저장하고, 그 강의실을 쓰는 수업은 예전 이름이 남는다고 적는다", async () => {
    const { ctx, calls } = setup();
    const plan = await manageSeason.propose(ctx, { action: "remove_classrooms", classrooms: ["과학실"] });
    expectCardSaid(plan, "manage_season");
    expect(plan.summary).toBe(
      "2026학년도 2학기 강의실에서 1개(과학실)를 지웁니다. 남는 강의실 2개. 이 강의실을 쓰는 수업 1개: 「물리 실험」. 그 수업에 적힌 강의실 이름은 예전 그대로 남습니다(화면에서 바꿀 때와 같음)."
    );
    const done = await manageSeason.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["classrooms", { classrooms: ["301호", "302호"] }]]);
    expect(done.summary.startsWith("2026학년도 2학기 강의실에서 1개(과학실)를 지웠습니다.")).toBe(true);
  });

  test("교과목은 과목 이름만으로도 찾아 이름을 바꾸고, 같은 이름이 이미 있으면 막는다", async () => {
    const { ctx, calls } = setup();
    const plan = await manageSeason.propose(ctx, { action: "rename_subjects", renames: [{ from: "통합과학", to: "과학 / 통합과학1" }] });
    expect(plan.summary).toContain("교과목 이름을 바꿉니다: 과학 / 통합과학 → 과학 / 통합과학1.");
    expect(plan.summary).toContain("수업 1개: 「물리 실험」.");
    await manageSeason.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls[0]).toEqual(["subjects", { label: ["교과", "과목"], data: [["국어", "공통국어"], ["수학", "공통수학"], ["과학", "통합과학1"]] }]);
    const clash = await manageSeason.propose(ctx, { action: "rename_subjects", renames: [{ from: "공통수학", to: "국어/공통국어" }] });
    expect(clash.summary).toContain("「국어 / 공통국어」 교과목이 이미 있습니다");
  });

  test("없는 이름은 비슷한 것을 알려 주고 카드를 만들지 않는다. 이미 같은 이름이면 바꿀 것이 없다", async () => {
    const { ctx, calls } = setup();
    const missing = await manageSeason.propose(ctx, { action: "remove_classrooms", classrooms: ["303"] });
    expect(missing.error).toBe("INVALID_INPUT");
    expect(missing.summary).toBe("이 학기 강의실 목록에 「303」이 없습니다.");
    const near = await manageSeason.propose(ctx, { action: "remove_classrooms", classrooms: ["과학"] });
    expect(near.summary).toContain("비슷한 것: 과학실.");
    const same = await manageSeason.propose(ctx, { action: "rename_classrooms", renames: [{ from: "301호", to: "301 호" }] });
    expect(same.read).toBe(true);
    expect(calls).toEqual([]);
  });
});
