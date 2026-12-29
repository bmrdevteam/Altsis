import getSeasonSetup from "../defs/getSeasonSetup.tool.js";
import manageSeason from "../defs/manageSeason.tool.js";
import { pickSeason } from "../lib/seasonSetup.js";
import { mustSayLines, stated } from "../../core/counts.js";

// 관리자 설정: 학기 준비 상태를 읽고(빠진 것은 코드가 셈) 강의실·교과목·기간을 확인 카드로 저장한다.
const manager = { _id: "u1", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const member = { ...manager, schools: [{ school: "s1", schoolAuth: "member" }] };
const NOW = { _id: "n".repeat(24), school: "s1", year: "2026학년도", term: "2학기", period: { start: "2026-08-20", end: "2027-01-10" }, isActivated: true,
  classrooms: ["301호"], subjects: { label: ["교과", "과목"], data: [["국어", "공통국어"]] },
  formTimetable: { title: "기본 시간표", data: [1] }, formSyllabus: { title: "", data: [] }, formEvaluation: [{ text: "세특" }], updatedAt: new Date("2026-12-01T00:00:00Z") };
const NEXT = { _id: "x".repeat(24), school: "s1", year: "2027학년도", term: "1학기", period: { start: "2027-03-02", end: "" }, isActivated: false,
  classrooms: [], subjects: { label: ["교과", "과목"], data: [] }, formEvaluation: [], updatedAt: new Date("2026-12-10T00:00:00Z") };
const OTHER = { ...NEXT, _id: "o".repeat(24), school: "s9", year: "2027학년도", term: "1학기" };
const ROSTER = { registrations: [{ role: "teacher" }, { role: "student", grade: "1", group: "" }, { role: "student", grade: "1", group: "2" }], courses: [{ teachers: [{ confirmed: true }] }] };
const ok = (calls, name) => async (req, res) => (calls.push([name, req.params?._id, req.body]), res.status(200).send({}));

const ctx = (user = manager, extra = {}) => ({
  user,
  academyId: "acad",
  season: { _id: NOW._id },
  userMessage: "",
  pageContext: {},
  ...extra,
  deps: { loadSeasons: async () => [NEXT, NOW, OTHER], loadSeasonRoster: async () => ROSTER, ...(extra.deps || {}) },
});

describe("학기 고르기", () => {
  test("비우면 지금 학기, 「다음 학기」는 기간 순서로 다음", () => {
    expect(pickSeason([NEXT, NOW], "", NOW._id).row).toBe(NOW);
    expect(pickSeason([NEXT, NOW], "다음 학기", NOW._id).row).toBe(NEXT);
    expect(pickSeason([NEXT, NOW], "2027 1학기", NOW._id).row).toBe(NEXT);
    expect(pickSeason([NOW], "다음 학기", NOW._id).error).toMatch(/다음 학기가 아직 없습니다.*새로운 학기 추가/);
  });
});

describe("학기 준비 상태 읽기", () => {
  test("빠진 것은 코드가 셈한 것만 낸다", async () => {
    const out = await getSeasonSetup.handler(ctx(), { semester: "다음 학기" });
    expect(out.season.label).toBe("2027학년도 1학기");
    expect(out.gaps).toEqual(expect.arrayContaining([
      "학기 기간(시작·끝 날짜)이 비어 있습니다.",
      "교과목이 하나도 없습니다(수업 개설 때 교과를 고를 수 없음).",
      "강의실이 하나도 없습니다(수업 개설 때 강의실을 고를 수 없음).",
      "반이 비어 있는 학생 1명이 있습니다.",
      "시간표 양식이 지정되지 않았습니다.",
    ]));
    expect(mustSayLines(out.mustSay)).toEqual(out.gaps.map((gap) => gap.replace(/^(반|학년)이 비어 있는 학생 (\d+)명이 있습니다\.$/, "$1이 비어 있는 학생: $2명")));
    expect(out.links[0].path).toBe("/admin/schools/s1#학기");
    const now = await getSeasonSetup.handler(ctx(), {});
    expect(now.gaps).toContain("강의계획서 양식이 지정되지 않았습니다.");
    expect(now.gaps).not.toContain("교과목이 하나도 없습니다(수업 개설 때 교과를 고를 수 없음).");
  });

  test("학교 관리자가 아니면 읽지 않고, 다른 학교 학기는 고르지 않는다", async () => {
    const out = await getSeasonSetup.handler(ctx(member), {});
    expect(out.error).toMatch(/학교 관리자만/);
    const other = await getSeasonSetup.handler(ctx(), { semester: "o".repeat(24) });
    expect(other.season).toBeUndefined();
  });

  test("저장된 학기 목록(비활성 포함)을 함께 내어, 방금 만든 학기가 있는지 화면 표 대신 저장된 값으로 답한다 (#904)", async () => {
    const out = await getSeasonSetup.handler(ctx(), { semester: "2027학년도 1학기" });
    expect(out.seasons).toEqual(["2026학년도 2학기(활성, 2026-08-20~2027-01-10)", "2027학년도 1학기(비활성, 2027-03-02~?)"]);
    expect(out.summary).toContain("이 학교에 저장된 학기 2개: 2026학년도 2학기(활성");
    const missing = await getSeasonSetup.handler(ctx(), { semester: "2028학년도 1학기" });
    expect(missing.season).toBeUndefined();
    expect(missing.summary).toContain("이 학교에 저장된 학기 2개");
  });
});

describe("학기 준비 쓰기", () => {
  test("강의실 더하기는 있던 것을 남기고 겹친 것은 건너뛴다", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { seasonControllers: { updateClassrooms: ok(calls, "classrooms") } } });
    const plan = await manageSeason.propose(run, { action: "add_classrooms", classrooms: ["301호", "302호", "302 호", "과학실"] });
    expect(plan.summary).toBe("2026학년도 2학기 강의실에 2개(302호, 과학실)를 더합니다. 이미 있는 2개는 건너뜁니다. 있던 강의실 1개는 그대로입니다.");
    const done = await manageSeason.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["classrooms", NOW._id, { classrooms: ["301호", "302호", "과학실"] }]]);
    expect(done.summary).toContain("더했습니다.");
  });

  test("교과목은 학기 열 모양대로 나누고, 칸 수가 다르면 저장하지 않는다", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { seasonControllers: { updateSubjects: ok(calls, "subjects") } } });
    const plan = await manageSeason.propose(run, { action: "add_subjects", semester: "다음 학기", subjects: ["국어 / 공통국어", "수학/공통수학"] });
    await manageSeason.commit(run, plan.input, { pin: plan.pin });
    expect(calls[0][2]).toEqual({ label: ["교과", "과목"], data: [["국어", "공통국어"], ["수학", "공통수학"]] });
    const bad = await manageSeason.propose(run, { action: "add_subjects", subjects: ["공통국어"] });
    expect(bad.summary).toMatch(/칸 수가 학기 교과목 열\(교과 \/ 과목\)과 맞지 않습니다/);
    const same = await manageSeason.propose(run, { action: "add_subjects", subjects: ["국어/공통국어"] });
    expect(same.read).toBe(true);
  });

  test("기간은 시작이 끝보다 늦으면 막고, 한쪽만 줘도 다른 쪽을 채워 보낸다", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { seasonControllers: { updatePeriod: ok(calls, "period") } } });
    const late = await manageSeason.propose(run, { action: "set_period", start: "2027-02-01" });
    expect(late.summary).toMatch(/시작 날짜가 끝 날짜보다 늦습니다\(시작 2027-02-01, 끝 2027-01-10\)/);
    const plan = await manageSeason.propose(run, { action: "set_period", semester: "다음 학기", end: "2027-07-20" });
    expect(plan.summary).toContain("2027-03-02 ~ 2027-07-20");
    await manageSeason.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["period", NEXT._id, { start: "2027-03-02", end: "2027-07-20" }]]);
  });

  test("카드 뒤 학기가 바뀌었거나 관리자가 아니면 저장하지 않는다", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { seasonControllers: { updateClassrooms: ok(calls, "classrooms") } } });
    const plan = await manageSeason.propose(run, { action: "add_classrooms", classrooms: ["303호"] });
    const changed = ctx(manager, { deps: { loadSeasons: async () => [{ ...NOW, updatedAt: new Date() }], seasonControllers: { updateClassrooms: ok(calls, "classrooms") } } });
    await expect(manageSeason.commit(changed, plan.input, { pin: plan.pin })).rejects.toThrow(/카드를 만든 뒤 학기 설정이 바뀌었습니다/);
    const denied = await manageSeason.propose(ctx(member), { action: "add_classrooms", classrooms: ["303호"] });
    expect(denied.summary).toMatch(/학교 관리자만/);
    expect(calls).toEqual([]);
  });

  test("새 학기는 비활성으로 만들고, 앞 학기에서 설정·등록을 복사한다고 숫자로 말한다", async () => {
    const calls = [];
    const create = async (req, res) => (calls.push(req.body), res.status(200).send({ season: { _id: "z".repeat(24), school: "s1" } }));
    const run = ctx(manager, { school: { _id: "s1" }, deps: { seasonControllers: { create } } });
    const plan = await manageSeason.propose(run, { action: "create", year: "2027", term: "2학기", start: "2027-08-20", copyFrom: "지금 학기" });
    expect(plan.summary).toContain("「2027학년도 2학기」를 새로 만들고 2026학년도 2학기에서 복사합니다");
    expect(plan.summary).toContain("등록 3명(교사 1명, 학생 2명");
    expect(plan.summary).toContain("수업·반복 일정은 복사하지 않습니다");
    const done = await manageSeason.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([{ school: "s1", year: "2027학년도", term: "2학기", period: { start: "2027-08-20" }, copyFrom: NOW._id }]);
    expect(done.summary).toContain("새로 만들고 2026학년도 2학기에서 복사했습니다");
    const dup = await manageSeason.propose(run, { action: "create", year: "2027", term: "1학기" });
    expect(dup.read).toBe(true);
    const empty = await manageSeason.propose(run, { action: "create", term: "1학기" });
    expect(empty.summary).toMatch(/학년도\(예: 2027\)와 학기 이름/);
    const guessed = await manageSeason.propose(run, { action: "create", copyFrom: "지금 학기" });
    expect(guessed.summary).toContain("「2027학년도 2학기」를 새로 만들고");
    expect(guessed.summary).toContain("학년도·학기 이름은 마지막 학기(2027학년도 1학기) 다음으로 정했습니다");
    const onlyNow = ctx(manager, { school: { _id: "s1" }, deps: { loadSeasons: async () => [NOW], seasonControllers: { create } } });
    expect((await manageSeason.propose(onlyNow, { action: "create" })).summary).toContain("「2027학년도 1학기」를 빈 학기로");
  });

  test("학기 양식 지정은 그 종류의 관리자 양식 하나만, 다른 학교 양식은 고르지 않는다", async () => {
    const calls = [];
    const FORMS = [
      { _id: "f".repeat(24), title: "2027 기본 시간표", type: "timetable" },
      { _id: "g".repeat(24), title: "다른 학교 시간표", type: "timetable", school: "s9" },
    ];
    const run = ctx(manager, { deps: { loadSeasonForms: async (type) => FORMS.filter((f) => f.type === type), seasonControllers: { updateFormTimetable: ok(calls, "timetable") } } });
    const plan = await manageSeason.propose(run, { action: "set_form", semester: "다음 학기", formType: "timetable", form: "2027 기본 시간표" });
    expect(plan.summary).toBe("2027학년도 1학기 시간표 양식을 「2027 기본 시간표」로 지정합니다(지금 없음). 이 학기에 이미 입력된 내용이 있으면 서버가 바꾸지 않습니다.");
    const done = await manageSeason.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["timetable", NEXT._id, { form: "f".repeat(24) }]]);
    expect(done.summary).toContain("지정했습니다");
    const other = await manageSeason.propose(run, { action: "set_form", formType: "timetable", form: "g".repeat(24) });
    expect(other.error).toBe("INVALID_INPUT");
  });
});


describe("학기 평가 항목 지정", () => {
  const EVAL = { ...NEXT, formEvaluation: [{ label: "세특", type: "input", combineBy: "term", authOption: "editByTeacher", auth: { edit: { student: false, teacher: true }, view: { student: false, teacher: true } } }] };
  const run = (calls, extra = {}) => ctx(manager, { deps: { loadSeasons: async () => [EVAL, NOW], hasEvaluationData: async () => false, seasonControllers: { updateFormEvaluation: ok(calls, "evaluation") }, ...extra } });

  test("더하기는 관리자 화면과 같은 권한으로, 고치기·빼기는 이름으로 찾는다", async () => {
    const calls = [];
    const r = run(calls);
    const plan = await manageSeason.propose(r, { action: "set_evaluation", semester: "다음 학기",
      evaluationAdd: [{ label: "자기 성찰", editBy: "student" }, { label: "성취도", kind: "select", options: ["A", "B", "C"] }] });
    expect(plan.error).toBeUndefined();
    expect(plan.summary).toContain("2027학년도 1학기 평가 항목을 바꿉니다");
    expect(plan.summary).toContain("평가 입력이 시작되면 다시 바꿀 수 없습니다");
    await manageSeason.commit(r, plan.input, { pin: plan.pin });
    const sent = calls[0][2].formEvaluation;
    expect(calls[0][1]).toBe(NEXT._id);
    expect(sent.map((item) => item.label)).toEqual(["세특", "자기 성찰", "성취도"]);
    expect(sent[1].auth).toEqual({ edit: { student: true, teacher: false }, view: { student: true, teacher: true } });
    expect(sent[2]).toMatchObject({ type: "select", options: ["A", "B", "C"], auth: { edit: { student: false, teacher: true } } });

    const change = await manageSeason.propose(r, { action: "set_evaluation", semester: "다음 학기",
      evaluationChange: [{ label: "세특", newLabel: "세부 능력 특기사항", editBy: "teacher_student_view" }], evaluationRemove: [] });
    await manageSeason.commit(r, change.input, { pin: change.pin });
    expect(calls[1][2].formEvaluation).toEqual([expect.objectContaining({ label: "세부 능력 특기사항",
      auth: { edit: { student: false, teacher: true }, view: { student: true, teacher: true } } })]);

    const remove = await manageSeason.propose(r, { action: "set_evaluation", semester: "다음 학기", evaluationRemove: ["세특"] });
    await manageSeason.commit(r, remove.input, { pin: remove.pin });
    expect(calls[2][2].formEvaluation).toEqual([]);
  });

  test("입력된 평가가 있거나, 없는 이름·고를 값 없는 고르기 칸이면 카드를 만들지 않는다", async () => {
    const locked = await manageSeason.propose(run([], { hasEvaluationData: async () => true }), { action: "set_evaluation", semester: "다음 학기", evaluationAdd: [{ label: "자기 성찰" }] });
    expect(locked.error).toBe("INVALID_INPUT");
    expect(locked.summary).toMatch(/이미 입력된 평가가 있어/);
    expect(locked.summary).toMatch(/다음 학기는 아직 없습니다.*새 학기를 만들어야/);
    const lockedNow = await manageSeason.propose(run([], { hasEvaluationData: async () => true }), { action: "set_evaluation", evaluationAdd: [{ label: "자기 성찰" }] });
    expect(lockedNow.summary).toMatch(/다음 학기\(2027학년도 1학기\)라면 semester에 넣어/);
    const missing = await manageSeason.propose(run([]), { action: "set_evaluation", semester: "다음 학기", evaluationRemove: ["출결"] });
    expect(missing.summary).toMatch(/없는 이름: 출결.*지금 항목: 세특/);
    const noOptions = await manageSeason.propose(run([]), { action: "set_evaluation", semester: "다음 학기", evaluationAdd: [{ label: "등급", kind: "select" }] });
    expect(noOptions.summary).toMatch(/options/);
    const same = await manageSeason.propose(run([]), { action: "set_evaluation", semester: "다음 학기", evaluationAdd: [{ label: "세특" }] });
    expect(same.read).toBe(true);
  });

  test("카드를 만든 뒤 관리자가 아니게 되면, 누를 때 학기를 바꾸지 않는다(#865)", async () => {
    const calls = [];
    const controllers = { seasonControllers: { updateClassrooms: ok(calls, "classrooms") } };
    const plan = await manageSeason.propose(ctx(manager, { deps: controllers }), { action: "add_classrooms", classrooms: ["303호"] });
    expect(plan.error).toBeUndefined();
    await expect(
      manageSeason.commit(ctx(member, { deps: controllers }), { action: "add_classrooms", classrooms: ["303호"] }, { pin: plan.pin })
    ).rejects.toThrow(/관리자/);
    expect(calls).toEqual([]);
  });
});
