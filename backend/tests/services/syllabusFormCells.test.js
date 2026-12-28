/** 계획서를 이미 쓴 학기의 양식 바꾸기: 쓴 칸이 모두 남는 양식(칸을 더한 양식)만 반영한다. */
import { compareSyllabusForms } from "../../src/services/syllabusFormCells.js";
import { canApplySyllabusForm, hasSyllabusInfoData, listSyllabusFormUpdates } from "../../src/services/seasonFormValidation.js";

var mockState = {};
jest.mock("../../src/log/logger.js", () => ({ logger: { info: () => undefined, error: () => undefined } }));
jest.mock("../../src/models/index.js", () => {
  const model = (name) => () => ({
    find: (query) => ({
      select: async () => mockState[name].filter((doc) => query.season === undefined || doc.season === query.season),
    }),
  });
  return { __esModule: true, Syllabus: model("Syllabus"), Form: model("Form"), Enrollment: model("Enrollment"), Registration: model("Registration") };
});

const head = (text) => ({ type: "paragraph", id: `h-${text}`, data: { text } });
const goal = { type: "input", id: "goal", name: "목표" };
const level = (values) => ({ type: "select", id: "level", options: values.map((value) => ({ id: value, value, text: value })) });
const photo = { type: "file", id: "photo", fileAccept: "image" };
const form = (...rows) => [{ type: "paragraph", data: { text: "머리글" } }, { type: "table", data: { table: rows } }];

const now = form([head("목표"), goal], [head("수준"), level(["기초", "심화"])]);
const infos = [{ goal: "텃밭을 가꾼다", level: "기초" }];

describe("compareSyllabusForms", () => {
  test("칸을 더한 양식은 되고, 이름이 없으면 왼쪽 제목 칸 글로 알린다", () => {
    const next = form([head("목표"), goal], [head("수준"), level(["기초", "심화"])], [head("<b>사진</b>"), photo]);
    expect(compareSyllabusForms(now, next, infos)).toEqual({ safe: true, changed: true, added: ["사진"] });
  });

  test("같은 양식은 바뀐 것이 없다", () => {
    expect(compareSyllabusForms(now, JSON.parse(JSON.stringify(now)), infos)).toEqual({ safe: true, changed: false, added: [] });
  });

  test("모양과 순서만 바꾼 양식도 되고, 더한 칸은 없다", () => {
    const next = form([head("수준"), level(["심화", "기초", "입문"])], [head("배움 목표"), { ...goal, required: true }]);
    expect(compareSyllabusForms(now, next, infos)).toEqual({ safe: true, changed: true, added: [] });
  });

  test.each([
    ["칸을 지운", form([head("목표"), goal])],
    ["셀 타입을 바꾼", form([{ ...goal, type: "file" }], [level(["기초", "심화"])])],
    ["선택지를 지운", form([goal], [level(["심화"])])],
    ["모두 다른", form([{ ...goal, id: "g2" }], [{ ...level(["기초", "심화"]), id: "l2" }])],
    ["빈", []],
  ])("%s 양식은 안 된다", (_, next) => {
    expect(compareSyllabusForms(now, next, infos).safe).toBe(false);
  });

  test("예전처럼 셀 이름에 쓴 값이 있으면 그 칸의 이름을 바꿀 수 없다", () => {
    const next = form([{ ...goal, name: "배움 목표" }], [level(["기초", "심화"])]);
    expect(compareSyllabusForms(now, next, infos).safe).toBe(true);
    expect(compareSyllabusForms(now, next, [{ 목표: "옛 글" }]).safe).toBe(false);
  });

  test("id가 없는 옛 칸은 이름으로 견준다", () => {
    const old = form([{ type: "input", name: "배경" }]);
    expect(compareSyllabusForms(old, form([{ type: "input", name: "배경" }], [photo]), [{ 배경: "글" }])).toMatchObject({ safe: true, added: [""] });
    expect(compareSyllabusForms(old, form([{ type: "input", name: "다른" }]), [{ 배경: "글" }]).safe).toBe(false);
  });
});

describe("학기에 반영하기", () => {
  const added = form([head("목표"), goal], [head("수준"), level(["기초", "심화"])], [head("사진"), photo]);
  const removed = form([head("목표"), goal]);
  const formDoc = (_id, title, data) => ({ _id, toObject: () => ({ _id, title, data }), title });
  const season = { _id: "s1", formSyllabus: { title: "강의계획서", data: now } };

  beforeEach(() => {
    mockState = {
      Syllabus: [{ season: "s1", info: infos[0] }, { season: "s1", info: {} }, { season: "s2", info: { goal: "다른 학기" } }],
      Form: [formDoc("f1", "강의계획서", added), formDoc("f2", "다른 양식", removed), formDoc("f3", "그대로", now)],
    };
  });

  test("쓴 계획서가 있으면 칸을 더한 양식만 목록에 나온다", async () => {
    expect(await listSyllabusFormUpdates("acad", season)).toEqual({ written: 1, forms: [{ _id: "f1", title: "강의계획서", added: ["사진"] }] });
    expect(await canApplySyllabusForm("acad", season, added)).toBe(true);
    expect(await canApplySyllabusForm("acad", season, removed)).toBe(false);
  });

  test("쓴 계획서가 없으면 어느 양식이든 되고, 목록은 비어 있다", async () => {
    mockState.Syllabus = [{ season: "s1", info: { goal: " " } }];
    expect(await hasSyllabusInfoData("acad", "s1")).toBe(false);
    expect(await listSyllabusFormUpdates("acad", season)).toEqual({ written: 0, forms: [] });
    expect(await canApplySyllabusForm("acad", season, removed)).toBe(true);
  });
});
