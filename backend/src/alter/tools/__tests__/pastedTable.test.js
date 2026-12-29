import { expectCardSaid } from "./helpers/cardSaid.js";
import saveCourseEvaluations from "../defs/saveCourseEvaluations.tool.js";
import { tableEntries } from "../lib/evaluationTable.js";
import { pastedTableNote, splitRecords, studentTableFrom, studentTableIn } from "../lib/pastedTable.js";

const SETEUK = "세부 능력 및 특기 사항";
const form = [
  { label: SETEUK, type: "input", authOption: "editByTeacher" },
  { label: "성취도", type: "select", options: ["A", "B", "C"], authOption: "editByTeacherAndStudentCanView" },
  { label: "출석 점수", type: "input-number", authOption: "editByTeacher" },
  { label: "자기평가", type: "input", authOption: "editByStudent" },
];
const row = (id, name, evaluation = {}, studentId = `2${id}`) => ({ _id: id.padEnd(24, "0"), studentId, studentName: name, evaluation });
const rows = [row("a1", "김하늘"), row("a2", "이바다", { 성취도: "B" }), row("a3", "박구름"), row("a4", "박구름", {}, "2a4x")];
const course = { _id: "s".repeat(24), classTitle: "2학년 과학" };

describe("붙여 넣은 학생 표 읽기(lib/pastedTable)", () => {
  test("엑셀에서 붙여 넣은 탭 표를 말 속에서 찾고, 번호 같은 열은 넣을 열에서 뺀다", () => {
    const message = "2학년 과학 수행평가 이거 넣어 줘\n번호\t이름\t성취도\t출석 점수\n1\t김하늘\tA\t95\n2\t이바다\tB\t88\n\n고마워요";
    const table = studentTableFrom({ message });
    expect(table.source).toBe("이번 말에 붙여 넣은 표");
    expect(table.columns.map((one) => one.header)).toEqual(["성취도", "출석 점수"]);
    expect(table.students.map((one) => [one.name, one.cells[2], one.cells[3]])).toEqual([
      ["김하늘", "A", "95"],
      ["이바다", "B", "88"],
    ]);
  });

  test("CSV 첨부의 따옴표 안 쉼표·줄바꿈은 한 칸이고, 첨부가 말보다 먼저다", () => {
    const text = '학번,이름,세특\n2a1,김하늘,"광합성 실험에서 변인을 스스로 설계함,\n결과를 그래프로 정리함."\n2a3,박구름,\n';
    const table = studentTableFrom({ message: "이 파일 세특에 넣어 줘", attachments: [{ kind: "text", name: "세특.csv", text }] });
    expect(table.source).toBe("첨부 「세특.csv」");
    expect(table.students[0].cells[2]).toBe("광합성 실험에서 변인을 스스로 설계함,\n결과를 그래프로 정리함.");
    expect(table.students.map((one) => one.id)).toEqual(["2a1", "2a3"]);
  });

  test("마크다운 표도 읽고, 학생 열이 없는 쉼표 글은 표가 아니다", () => {
    const md = "| 이름 | 성취도 |\n|---|---|\n| 김하늘 | A |\n| 박구름 | C |";
    expect(studentTableIn(md).rows).toEqual([["김하늘", "A"], ["박구름", "C"]]);
    expect(studentTableIn("오늘 회의는 3시, 장소는 과학실, 준비물은 노트북입니다")).toBe(null);
    expect(studentTableFrom({ message: "성취도 A로 김하늘 넣어 줘" })).toBe(null);
  });

  test("앞 말에 붙여 넣은 표를 이번 말(\"응 넣어 줘\")에서 쓴다", () => {
    const history = [{ role: "user", content: "이름\t성취도\n김하늘\tA" }, { role: "assistant", content: "어느 수업인가요?" }];
    expect(studentTableFrom({ message: "2학년 과학이요", history }).source).toBe("바로 앞 말에 붙여 넣은 표");
  });

  test("앞 턴에 첨부한 파일(서버가 다시 읽은 carried)을 되물은 뒤 짧은 답(\"수행평가\")에서 쓴다", () => {
    const carried = [{ kind: "text", name: "성취도.csv", text: "이름,성취도\n김하늘,A\n박구름,B", carried: true }];
    const table = studentTableFrom({ message: "수행평가", history: [{ role: "user", content: "이거 2학년 과학 수업에 넣어 줘" }], carried });
    expect(table.source).toBe("앞서 첨부한 「성취도.csv」");
    expect(table.students.map((one) => one.name)).toEqual(["김하늘", "박구름"]);
    // 이번 턴에 새로 첨부하거나 붙여 넣은 표가 앞 턴 첨부보다 먼저다.
    expect(studentTableFrom({ message: "이름,세특\n김하늘,탐구", carried }).source).toBe("이번 말에 붙여 넣은 표");
  });

  test("칸이 머리줄보다 많은 줄은 읽지 않고 그 수를 알린다", () => {
    expect(splitRecords('a,"b,c"\nd,e', ",")).toEqual([["a", "b,c"], ["d", "e"]]);
    const table = studentTableFrom({ message: "이름,세특\n김하늘,탐구 보고서, 발표 우수\n박구름,성실함" });
    expect(table.badRows).toBe(1);
    expect(pastedTableNote(table, { evaluationTool: true })).toMatch(
      /^이번 말에 붙여 넣은 표: 학생 1명, 넣을 수 있는 열 「세특」\. 칸 수가 머리줄보다 많은 줄 1개는 읽지 않았습니다\. .*fromTable: true/
    );
    expect(pastedTableNote(table)).not.toMatch(/fromTable/);
  });
});

describe("표 → 평가 칸(lib/evaluationTable)", () => {
  test("열은 평가 항목에, 줄은 수강생에 맞추고 빈 칸은 넣지 않으며 맞지 않는 열은 한 번만 알린다", () => {
    const table = studentTableFrom({
      message: "아이디\t이름\t성취\t출석 점수\t자기평가\t메모2\n\t김하늘\tA\t\t좋음\tx\n2a4x\t박구름\tB\t90\t\t",
    });
    const out = tableEntries({ table, form, rows });
    expect(out.used).toEqual([
      { header: "성취", label: "성취도" },
      { header: "출석 점수", label: "출석 점수" },
    ]);
    expect(out.entries).toEqual([
      { student: "김하늘", label: "성취도", value: "A" },
      { student: "2a4x", label: "성취도", value: "B" },
      { student: "2a4x", label: "출석 점수", value: "90" },
    ]);
    expect(out.problems).toEqual([
      "표의 「자기평가」 열: 이 학기 평가 양식의 교사 항목이 아니라 넣지 않습니다",
      "표의 「메모2」 열: 이 학기 평가 양식의 교사 항목이 아니라 넣지 않습니다",
    ]);
  });
});

describe("이름이 다른 열(햇살중 실측: 「성취도」 열인데 양식엔 「수행평가」뿐)", () => {
  const school = [
    { label: "수행평가", type: "select", options: ["A", "B", "C"], authOption: "editByTeacher" },
    { label: SETEUK, type: "input", authOption: "editByTeacher" },
  ];
  const table = studentTableFrom({ message: "이름\t성취도\n김하늘\tA\n박구름\tC" });

  test("맞는 열이 없으면 넣을 수 있는 항목과 값이 맞는 항목을 사실로 알린다(넣지는 않는다)", () => {
    const out = tableEntries({ table, form: school, rows });
    expect(out.entries).toEqual([]);
    expect(out.problems[0]).toMatch(/「성취도」 열: .*넣지 않습니다\(값은 모두 「수행평가」 항목 선택지에 듭니다\)/);
    expect(out.problems[1]).toMatch(/교사 입력 항목은 「수행평가」, 「세부 능력 및 특기 사항」입니다\. .*columns/);
  });

  test("사용자가 정한 짝(columns)이 있으면 그 항목에 넣고, 없는 열·항목은 알린다", () => {
    const out = tableEntries({ table, form: school, rows, columns: [{ header: "성취도", label: "수행평가" }] });
    expect(out.used).toEqual([{ header: "성취도", label: "수행평가" }]);
    expect(out.entries).toEqual([
      { student: "김하늘", label: "수행평가", value: "A" },
      { student: "박구름", label: "수행평가", value: "C" },
    ]);
    const bad = tableEntries({ table, form: school, rows, columns: [{ header: "성취도", label: "출석" }, { header: "점수", label: "수행평가" }] });
    expect(bad.problems).toEqual(expect.arrayContaining(["짝지은 「점수」 열이 표에 없습니다", "표의 「성취도」 열: 짝지은 「출석」은 이 학기 평가 양식의 교사 항목이 아닙니다"]));
  });
});

describe("save_course_evaluations fromTable", () => {
  const ctx = (pastedTable) => ({
    user: { _id: "t1" },
    academyId: "acad",
    school: { _id: "school1" },
    seasonId: "season1",
    pastedTable,
    deps: { loadEvaluationTarget: async () => ({ course, form, rows, allowed: true }) },
  });

  test("표를 코드가 칸으로 바꿔 한 카드에 담고, 카드 입력은 학생 id로 고정된 칸이다", async () => {
    const table = studentTableFrom({ message: "이름\t성취도\t출석 점수\n김하늘\tA\t95\n이바다\tC\t80\n최별\tA\t70" });
    const plan = await saveCourseEvaluations.propose(ctx(table), { course: "과학", fromTable: true });
    expectCardSaid(plan, "save_course_evaluations");
    expect(plan.summary).toMatch(/^이번 말에 붙여 넣은 표에서 읽음\. 「2학년 과학」 평가 성취도·출석 점수 칸에 2명 저장/);
    expect(plan.summary).toMatch(/이미 쓴 칸 1개는 그대로 둡니다/);
    expect(plan.summary).toMatch(/넣지 못하는 것: 최별: 이 수업 수강생이 아닙니다/);
    expect(plan.input.entries).toEqual([
      { student: rows[0]._id, label: "성취도", value: "A" },
      { student: rows[0]._id, label: "출석 점수", value: "95" },
      { student: rows[1]._id, label: "출석 점수", value: "80" },
    ]);
    expect(plan.input.fromTable).toBeUndefined();
    expect(saveCourseEvaluations.input.safeParse(plan.input).success).toBe(true);
  });

  test("표가 없거나 맞는 열이 없으면 저장 카드를 내지 않고 이유를 돌려준다", async () => {
    const none = await saveCourseEvaluations.propose(ctx(null), { course: "과학", fromTable: true });
    expect(none.summary).toMatch(/붙여 넣거나 첨부한 학생 표가 없습니다/);
    const wrong = await saveCourseEvaluations.propose(ctx(studentTableFrom({ message: "이름\t키\n김하늘\t160" })), { course: "과학", fromTable: true });
    expect(wrong.summary).toMatch(/「키」 열: 이 학기 평가 양식의 교사 항목이 아니라/);
    const empty = await saveCourseEvaluations.propose(ctx(null), { course: "과학" });
    expect(empty.summary).toMatch(/fromTable: true를 주세요/);
  });
});

test("한 학생이 여러 줄인 기록 표는 줄 수를 학생 수로 알리지 않는다(#2948)", () => {
  const text = "번호,이름,활동유형,인정시간\n1,가상01,교내,3\n1,가상01,지역,2.5\n2,가상02,교내,4";
  const note = pastedTableNote(studentTableFrom({ message: "", attachments: [{ kind: "text", name: "봉사.csv", text }] }));
  expect(note).toContain("3줄, 서로 다른 학생 2명");
  expect(note).not.toContain("학생 3명");
});
