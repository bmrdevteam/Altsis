import { expectCardSaid } from "./helpers/cardSaid.js";
import saveSyllabusInfo from "../defs/saveSyllabusInfo.tool.js";
import { saveSyllabusDraft, syllabusDraftToInput } from "../lib/syllabusDraftSave.js";
import { formForFields, pickSyllabusDraftFields, resolveSyllabusDraftContext } from "../lib/syllabusDraftTarget.js";
import {
  matchSyllabusField,
  nextSyllabusInfo,
  planSyllabusSave,
  syllabusEditBlock,
  syllabusFieldList,
  syllabusFields,
  syllabusPinOf,
  syllabusSaveFields,
  syllabusSaveSummary,
} from "../lib/syllabusWrite.js";

const formSyllabus = {
  data: [
    { type: "paragraph", data: { text: "강의계획서" } },
    {
      type: "table",
      data: {
        table: [
          [{ type: "text", name: "제목" }, { type: "input", id: "goal", name: "학습 목표" }],
          [{ type: "input", id: "assess", name: "평가 방법" }, { type: "input", id: "weekly", name: "주차별 계획" }],
          [{ type: "input", id: "assess", name: "평가 방법" }, { type: "input", name: "준비물" }],
        ],
      },
    },
  ],
};
const fields = syllabusFields(formSyllabus);
const T1 = "t1";
const course = (id, title, extra = {}) => ({
  _id: `c${id}`.padEnd(24, "0"),
  classTitle: title,
  user: "t9",
  teachers: [{ _id: T1, userName: "멘토", confirmed: true }],
  count: 12,
  ...extra,
});
const science = course("1", "과학 A");
const history = course("2", "역사 탐구", { user: T1, teachers: [{ _id: "t8", confirmed: true }], count: 0 });
const full = {
  ...science,
  time: [{ label: "월1", day: "월", start: "09:00", end: "09:45" }],
  point: 2,
  classroom: "과학실",
  subject: ["과학", "물리"],
  limit: 20,
  info: { goal: "", assess: "수행평가 60%, 지필 40%", 준비물: "공책" },
};

describe("강의계획서 칸 값 정하기(lib/syllabusWrite)", () => {
  test("양식의 입력 칸만 id·이름으로 읽고, 말한 이름 일부로 찾는다", () => {
    expect(fields).toEqual([
      { id: "goal", name: "학습 목표", required: false },
      { id: "assess", name: "평가 방법", required: false },
      { id: "weekly", name: "주차별 계획", required: false },
      { id: "준비물", name: "준비물", required: false },
    ]);
    expect(matchSyllabusField(fields, "목표").field.id).toBe("goal");
    expect(matchSyllabusField(fields, "평가").field.id).toBe("assess");
    expect(matchSyllabusField(fields, "학습 목표").field.id).toBe("goal");
    expect(matchSyllabusField(fields, "교재").none).toBe(true);
  });

  it("칸 이름에 「. 」가 있어도 목록에서 「」로 감싸 잘리지 않게 하고, 「」째 쓴 이름도 맞춘다", () => {
    const dotted = [
      { id: "mentor", name: "평가계획.멘토. 평가계획" },
      { id: "ratio", name: "평가계획.멘토.비율" },
    ];
    expect(syllabusFieldList(dotted)).toBe("「평가계획.멘토. 평가계획」, 「평가계획.멘토.비율」");
    expect(matchSyllabusField(dotted, "「평가계획.멘토. 평가계획」").field.id).toBe("mentor");
    expect(planSyllabusSave({ fields: dotted, entries: [{ field: "평가계획.멘토", value: "x" }] }).problems[0]).toContain("「」 안 이름을 그대로");
  });

  test("수업 수정 화면과 같은 저장 규칙: 멘토·관리자는 되고, 개설자는 승인 뒤·수강생 있으면 막힌다", () => {
    expect(syllabusEditBlock({ syllabus: science, userId: T1 })).toBe("");
    expect(syllabusEditBlock({ syllabus: science, userId: "t5", manager: true })).toBe("");
    expect(syllabusEditBlock({ syllabus: history, userId: T1 })).toMatch(/승인이 끝난 강의계획서라 개설자는/);
    expect(syllabusEditBlock({ syllabus: { ...history, teachers: [{ _id: "t8" }], count: 3 }, userId: T1 })).toMatch(/수강생이 있는 수업이라/);
    expect(syllabusEditBlock({ syllabus: { ...history, teachers: [{ _id: "t8" }] }, userId: T1 })).toBe("");
    expect(syllabusEditBlock({ syllabus: science, userId: "t5" })).toMatch(/내가 개설했거나 멘토인 수업이 아닙니다/);
    expect(syllabusEditBlock({ syllabus: science, userId: T1, permitted: false })).toMatch(/권한이 없습니다/);
  });

  test("빈 칸은 쓰고, 쓴 칸은 overwrite일 때만, 없는 칸은 이유와 함께", () => {
    const plan = planSyllabusSave({
      fields,
      info: full.info,
      entries: [
        { field: "학습 목표", value: "빛의 굴절을 실험으로 설명한다." },
        { field: "평가 방법", value: "수행평가 100%" },
        { field: "교재", value: "x" },
        { field: "준비물", value: "공책" },
      ],
    });
    expect(plan.changes).toEqual([{ id: "goal", name: "학습 목표", value: "빛의 굴절을 실험으로 설명한다.", before: "" }]);
    expect(plan.kept).toEqual(["평가 방법"]);
    expect(plan.problems).toEqual(["교재: 강의계획서 양식에 없는 칸입니다"]);
    const again = planSyllabusSave({ fields, info: full.info, entries: [{ field: "평가", value: "수행평가 100%" }], overwrite: true });
    expect(again.changes[0]).toMatchObject({ id: "assess", before: "수행평가 60%, 지필 40%" });
  });

  test("저장은 칸 id로 하고, 옛 이름 키는 지운다(화면과 같다)", () => {
    expect(nextSyllabusInfo({ "학습 목표": "옛 값", 준비물: "공책" }, [{ id: "goal", name: "학습 목표", value: "새 값" }])).toEqual({
      goal: "새 값",
      준비물: "공책",
    });
  });
});

const ctx = (extra = {}) => ({
  academyId: "eval",
  user: { _id: T1, academyId: "eval" },
  school: { _id: "school1" },
  seasonId: "season1",
  ...extra,
  deps: {
    loadSyllabusTarget: async () => ({ fields, permitted: true, manager: false, courses: [science, history] }),
    loadSyllabus: async (id) => (String(id) === science._id ? full : null),
    ...(extra.deps || {}),
  },
});

describe("save_syllabus_info: 확인 카드를 누르면 수업 수정 화면과 같은 API로 저장", () => {
  test("카드 글과 수업 id·칸 id로 고정한 입력, 지금 값 핀을 만든다", async () => {
    const plan = await saveSyllabusInfo.propose(ctx(), {
      course: "과학",
      entries: [
        { field: "학습 목표", value: "빛의 굴절을 실험으로 설명한다." },
        { field: "평가 방법", value: "수행평가 100%" },
      ],
    });
    expect(plan.summary).toBe(
      "「과학 A」 강의계획서 1칸 저장: 학습 목표(새로): 빛의 굴절을 실험으로 설명한다. 이미 쓴 칸 1개(평가 방법)는 그대로 둡니다."
    );
    expect(plan.input).toEqual({ course: science._id, entries: [{ field: "goal", value: "빛의 굴절을 실험으로 설명한다." }], overwrite: true });
    expect(plan.pin).toBe(syllabusPinOf(science._id, [{ id: "goal", before: "", value: "빛의 굴절을 실험으로 설명한다." }]));
  });

  test("저장할 칸이 없으면 양식의 빈 칸을 코드가 세어 준다(빈 칸 채워 달라는 말에 쓴 칸으로 시도한 경우)", async () => {
    const kept = await saveSyllabusInfo.propose(ctx(), { course: "과학 A", entries: [{ field: "평가 방법", value: "수행평가 100%" }] });
    expect(kept.summary).toMatch(/이미 쓴 칸 1개\(평가 방법\)는 덮어쓰라고 하지 않아 그대로 둡니다/);
    expect(kept.summary).toMatch(/양식 \d+칸 중 빈 칸: 학습 목표/);
  });

  test("고칠 수 없는 수업, 없는 수업, 수업 수정 화면이 열려 있을 때는 이유를 돌려준다", async () => {
    const blocked = await saveSyllabusInfo.propose(ctx(), { course: "역사 탐구", entries: [{ field: "학습 목표", value: "x" }] });
    expect(blocked.summary).toMatch(/^「역사 탐구」는 승인이 끝난 강의계획서라/);
    const unknown = await saveSyllabusInfo.propose(ctx(), { course: "음악", entries: [{ field: "학습 목표", value: "x" }] });
    expect(unknown.summary).toMatch(/내 수업: 과학 A, 역사 탐구/);
    const onScreen = await saveSyllabusInfo.propose(ctx({ pageContext: { pageType: "syllabus-edit" } }), {
      course: "과학 A",
      entries: [{ field: "학습 목표", value: "x" }],
    });
    expect(onScreen.summary).toMatch(/수업 개설·수정 화면이 열려 있어 따로 저장하지 않습니다/);
  });

  test("누르면 다른 칸은 지금 값 그대로, 세부 항목만 바꿔 같은 사용자로 저장한다", async () => {
    const calls = [];
    const syllabusControllers = {
      updateV2: async (req, res) => {
        calls.push({ id: req.params._id, body: req.body, user: req.user._id });
        res.status(200).send({ syllabus: {} });
      },
    };
    const run = ctx({ deps: { syllabusControllers } });
    const plan = await saveSyllabusInfo.propose(run, { course: "과학 A", entries: [{ field: "목표", value: "빛의 굴절을 설명한다." }] });
    expectCardSaid(plan, "save_syllabus_info");
    const done = await saveSyllabusInfo.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([
      {
        id: science._id,
        user: T1,
        body: {
          classTitle: "과학 A",
          time: full.time,
          point: 2,
          classroom: "과학실",
          subject: ["과학", "물리"],
          teachers: science.teachers,
          limit: 20,
          info: { goal: "빛의 굴절을 설명한다.", assess: "수행평가 60%, 지필 40%", 준비물: "공책" },
        },
      },
    ]);
    expect(done.summary).toBe("「과학 A」 강의계획서에 1칸을 저장했습니다: 학습 목표.");
    expect(done.links[0].path).toBe(`/courses/mentoring/${science._id}`);
    expect(done.refresh).toBe("syllabus");
  });

  test("카드를 만든 뒤 그 칸이 바뀌었으면 저장하지 않는다", async () => {
    const plan = await saveSyllabusInfo.propose(ctx(), { course: "과학 A", entries: [{ field: "목표", value: "새 목표" }] });
    const later = ctx({
      deps: {
        loadSyllabus: async () => ({ ...full, info: { ...full.info, goal: "누가 먼저 씀" } }),
        syllabusControllers: { updateV2: async () => { throw new Error("불리면 안 됨"); } },
      },
    });
    await expect(saveSyllabusInfo.commit(later, plan.input, { pin: plan.pin })).rejects.toMatchObject({ status: 409 });
  });
});

describe("강의계획서 초안: 화면 밖 문맥과 저장 카드", () => {
  test("말한 칸이 먼저, 없으면 빈 칸 전부, 다시 쓰라고 하면 쓴 칸도", () => {
    expect(pickSyllabusDraftFields({ fields, info: full.info, text: "과학 A 강의계획서 초안 써 줘" })).toEqual({
      fields: [fields[0], fields[2]],
      kept: ["평가 방법", "준비물"],
    });
    expect(pickSyllabusDraftFields({ fields, info: full.info, text: "과학 A 학습 목표 초안" }).fields).toEqual([fields[0]]);
    expect(pickSyllabusDraftFields({ fields, info: full.info, text: "과학 A 평가 방법 다시 써 줘" })).toEqual({ fields: [fields[1]], kept: [] });
  });

  test("쓸 칸만 남긴 양식을 실행기가 읽는 꼴로 넘긴다", () => {
    expect(syllabusFields(formForFields([fields[0], fields[2]]))).toEqual([
      { id: "goal", name: "학습 목표", required: false },
      { id: "weekly", name: "주차별 계획", required: false },
    ]);
  });

  test("수업 수정 화면이면 화면 문맥 그대로, 보기 화면이면 그 수업으로, 아니면 문장으로 고른다", async () => {
    const edit = { pageType: "syllabus-edit", formSyllabus };
    expect(await resolveSyllabusDraftContext({ ctx: { pageContext: edit } }, async () => { throw new Error("불리면 안 됨"); })).toBeNull();
    const seen = [];
    const load = async (args) => {
      seen.push(args.course);
      return { pageContext: { pageType: "syllabus", syllabusId: science._id, classTitle: "과학 A", keptFields: ["평가 방법"], fromServer: true } };
    };
    const found = await resolveSyllabusDraftContext({ ctx: { message: "강의계획서 초안", pageContext: { pageType: "syllabus", classTitle: "과학 A" } } }, load);
    expect(seen).toEqual(["과학 A"]);
    expect(found.ctx.pageContext.syllabusId).toBe(science._id);
    expect(found.note).toBe(" 수업은 「과학 A」로 골랐습니다. 이미 쓴 칸 1개는 그대로 두고 빈 칸만 씁니다.");
    const stop = await resolveSyllabusDraftContext({ ctx: { message: "강의계획서 초안" } }, async () => ({ summary: "어느 수업인지 물어보세요." }));
    expect(stop.stop).toBe("어느 수업인지 물어보세요.");
  });

  test("화면 밖 초안만 저장 카드를 내고, 화면 안 초안은 화면 저장에 맡긴다", async () => {
    const draft = { kind: "syllabus", items: [{ field: "학습 목표", value: "빛의 굴절을 설명한다." }, { field: "주차별 계획", value: " " }] };
    const page = { pageType: "syllabus", syllabusId: science._id, classTitle: "과학 A", fillEmptyOnly: true, fromServer: true };
    expect(syllabusDraftToInput(draft, page)).toEqual({ course: science._id, entries: [{ field: "학습 목표", value: "빛의 굴절을 설명한다." }] });
    const proposed = [];
    const propose = async (tool, run, input) => {
      proposed.push([tool.name, input]);
      return { confirmation: { id: "card1" } };
    };
    const saved = await saveSyllabusDraft({ ctx: { pageContext: page }, draft }, propose);
    expect(proposed).toEqual([["save_syllabus_info", { course: science._id, entries: [{ field: "학습 목표", value: "빛의 굴절을 설명한다." }] }]]);
    expect(saved.line).toMatch(/확인 카드를 누르면 「과학 A」 강의계획서에 저장됩니다/);
    const onScreen = await saveSyllabusDraft({ ctx: { pageContext: { pageType: "syllabus-edit" } }, draft }, propose);
    expect(onScreen).toEqual({ line: "" });
    expect(proposed).toHaveLength(1);
    const failed = await saveSyllabusDraft({ ctx: { pageContext: page }, draft }, async () => ({ summary: "승인이 끝난 강의계획서" }));
    expect(failed.line).toMatch(/아직 넣지 않았습니다\(승인이 끝난 강의계획서\)/);
  });
});

describe("고르는 칸(select) 저장 (#732)", () => {
  const withChoices = {
    data: [
      {
        type: "table",
        data: {
          table: [
            [{ type: "paragraph", data: { text: "가치분야" } }, { type: "select", id: "value", options: [{ id: "o1", value: "공동체", text: "공동체" }, { id: "o2", value: "샬롬", text: "샬롬" }] }],
            [{ type: "select", id: "grade", name: "등급기준", options: [{ id: "g1", value: "AF", text: "A – 매우 뛰어남 : 100-90 … F – 59점 이하" }, { id: "g2", value: "PF", text: "P/F" }] }],
            [{ type: "input", id: "goal", name: "학습 목표" }],
          ],
        },
      },
    ],
  };
  const all = syllabusSaveFields(withChoices);

  test("입력 칸과 고르는 칸을 함께 읽고, 칸 이름이 없으면 왼쪽 제목 칸 글을 쓴다", () => {
    expect(all.map((one) => one.name)).toEqual(["학습 목표", "가치분야", "등급기준"]);
    expect(syllabusFieldList(all)).toContain("「등급기준」(고르기: A – 매우 뛰어남 : 100-90 … F – 59점 이하 / P/F)");
  });

  test("말한 값을 선택지로 맞춰 value를 저장하고, 이미 고른 값도 덮어쓰기 없이 바꾼다", () => {
    const plan = planSyllabusSave({
      fields: all,
      info: { grade: "AF" },
      entries: [
        { field: "등급기준", value: "P/F 기준으로" },
        { field: "가치분야", value: "샬롬" },
      ],
    });
    expect(plan.problems).toEqual([]);
    expect(plan.changes).toEqual([
      expect.objectContaining({ id: "grade", value: "PF", before: "AF", shown: "P/F", choice: true }),
      // 저장된 값이 없으면 화면은 첫 선택지를 보이지만 저장된 것은 없다.
      expect.objectContaining({ id: "value", value: "샬롬", before: "", shownBefore: "", choice: true }),
    ]);
    expect(nextSyllabusInfo({ grade: "AF" }, plan.changes)).toEqual({ grade: "PF", value: "샬롬" });
    expect(syllabusSaveSummary({ title: "2학년 과학", changes: plan.changes })).toContain("등급기준: A – 매우 뛰어남");
  });

  test("선택지에 없는 값은 지어내지 않고 고를 수 있는 값을 돌려준다", () => {
    const plan = planSyllabusSave({ fields: all, info: {}, entries: [{ field: "가치분야", value: "창의성" }] });
    expect(plan.changes).toEqual([]);
    expect(plan.problems[0]).toContain("고를 수 있는 값: 공동체 / 샬롬");
  });
});

describe("save_syllabus_info: 저장 뒤 다시 읽기(#879)", () => {
  const input = { course: science._id, entries: [{ field: "goal", value: "실험 설계" }] };

  test("다시 읽은 칸이 저장한 값이면 확인되고, 다르면 몇 칸인지 알린다", async () => {
    const saved = ctx({ deps: { loadSyllabus: async () => ({ ...full, info: { ...full.info, goal: "실험 설계" } }) } });
    expect(await saveSyllabusInfo.verify(saved, input)).toEqual({ ok: true });
    expect(await saveSyllabusInfo.verify(ctx(), input)).toEqual({ ok: false, note: "강의계획서 1칸이 저장한 값과 다릅니다." });
    const gone = ctx({ deps: { loadSyllabus: async () => null } });
    expect((await saveSyllabusInfo.verify(gone, input)).ok).toBe(false);
  });
});
