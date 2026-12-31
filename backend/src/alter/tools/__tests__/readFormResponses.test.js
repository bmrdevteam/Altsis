import { resultLines } from "../lib/gradeSheet.js";
import { digestResponses } from "../lib/responseDigest.js";
import readFormResponses from "../defs/readFormResponses.tool.js";
import { titlesMatch } from "../lib/submissionStatus.js";

const form = {
  _id: "f1",
  title: "광합성 퀴즈",
  isDraft: false,
  settings: { quizMode: true },
  fields: [
    { _id: "a", label: "엽록체가 하는 일은?", type: "radio", options: ["광합성", "호흡", "소화"], correctAnswer: "광합성", points: 1 },
    { _id: "b", label: "이 단원 이해도", type: "scale" },
    { _id: "c", label: "광합성이 잘 일어나는 조건을 쓰세요.", type: "textarea" },
    { _id: "d", label: "안내", type: "content" },
    { _id: "e", label: "관심 주제", type: "checkbox", options: ["빛", "물", "온도"] },
  ],
};

const rows = [
  { _respondent: "s1", _respondentName: "가나", data: { a: "광합성", b: 4, c: "빛이 세고 이산화 탄소가 많을 때", e: ["빛", "온도"] } },
  { _respondent: "s2", _respondentName: "다라", data: { a: "호흡", b: 2, c: "물이 충분할 때", e: ["빛"] } },
  { _respondent: "s3", _respondentName: "마바", data: { a: "광합성", b: 3 } },
];

describe("digestResponses", () => {
  test("보기별 인원, 숫자 평균, 정답률, 서술 답 원문을 코드가 센다", () => {
    const out = digestResponses({ form, rows });
    const text = out.lines.join("\n");
    expect(out.respondents).toBe(3);
    expect(out.people).toBe(3);
    expect(text).toContain("퀴즈 점수: 평균 0.7/1점 · 만점 2명 · 가장 많이 틀린 문항 1번(맞힌 사람 2/3)");
    expect(text).toContain("광합성 2명(67%) / 호흡 1명(33%) / 소화 0명(0%) · 정답 「광합성」 맞힌 사람 2/3");
    expect(text).toContain("평균 3 · 가장 낮음 2 · 가장 높음 4");
    expect(text).toContain("답 2/3");
    expect(text).toContain("- 가나: 빛이 세고 이산화 탄소가 많을 때");
    expect(text).toContain("빛 2명(100%) / 물 0명(0%) / 온도 1명(50%)");
    expect(text).not.toContain("안내");
  });

  test("한 문항만 번호나 문항 글로 본다", () => {
    const one = digestResponses({ form, rows, question: "조건" });
    expect(one.questions).toBe(1);
    expect(one.lines[0]).toMatch(/^3\. \[서술\]/);
    expect(one.quiz).toBeUndefined();
    expect(digestResponses({ form, rows, question: 9 }).error).toBeTruthy();
  });

  test("날짜·시각 답은 사람마다 값을 보인다(체험학습 날짜가 시험과 겹치는지 보려면 값이 있어야 한다)", () => {
    const trip = {
      fields: [
        { _id: "d", type: "date", label: "날짜" },
        { _id: "t", type: "time", label: "출발 시각" },
        { _id: "ok", type: "approval", label: "담임 승인" },
      ],
    };
    const text = digestResponses({
      form: trip,
      rows: [
        { _respondent: "s1", _respondentName: "고바다", data: { d: "2026-12-17", t: "08:30" } },
        { _respondent: "s2", _respondentName: "류나무", data: { d: "2026-12-25" } },
      ],
    }).lines.join("\n");
    expect(text).toContain("1. [날짜] 날짜 · 답 2/2\n   - 고바다: 12월 17일(목)\n   - 류나무: 12월 25일(금)");
    expect(text).toContain("- 고바다: 08:30");
    expect(text).not.toContain("담임 승인");
  });

  test("여러 번 응답이면 명 대신 개로 센다", () => {
    const again = [...rows, { _respondent: "s1", _respondentName: "가나", data: { a: "소화" } }];
    const text = digestResponses({ form, rows: again }).lines.join("\n");
    expect(text).toContain("광합성 2개(50%)");
  });

  test("이름을 부른 학생의 답은 여럿 가운데서도 끝까지 보인다", () => {
    const report = { fields: ["a", "b", "c"].map((id) => ({ _id: id, label: id, type: "textarea" })) };
    const long = `${"조사했다. ".repeat(250)}해결 방안은 신고다.`;
    const names = ["[시험] 가온", "[시험] 나루", "[시험] 마루", "[시험] 라온", "[시험] 다온"];
    const read = (said) => digestResponses({ form: report, said, rows: names.map((name) => ({ _respondentName: name, data: { a: long, b: "짧은 답", c: "짧은 답" } })) }).lines.join("\n");
    expect(read("응답 정리해 줘")).not.toContain("해결 방안은 신고다.");
    expect(read("마루가 쓴 해결 방안이 뭐야?").split("해결 방안은 신고다.")).toHaveLength(2);
  });

  test("답이 적으면 끝까지 보이고, 기안문 답은 HTML이 아니라 읽을 글로 보인다", () => {
    const report = { fields: [{ _id: "a", label: "보고서", type: "textarea" }, { _id: "b", label: "기안문", type: "docResponse", content: "<p>(본문 작성)</p>" }] };
    const long = `${"조사했다. ".repeat(300)}해결 방안은 신고다.`;
    const read = (count, a = long) => digestResponses({ form: report, rows: Array.from({ length: count }, (_, i) => ({ _respondentName: `학생${i}`, data: { a, b: i ? "<p>(본문 작성)</p>" : "<table><tr><td>품목</td><td>종이</td></tr></table>" } })) }).lines.join("\n");
    expect(read(2)).toContain("해결 방안은 신고다.");
    expect(read(2)).toContain("품목 | 종이");
    expect(read(2)).toContain("(양식 그대로, 쓴 내용 없음)");
    expect(read(2)).not.toContain("<td>");
    expect(read(2)).not.toContain("뒤가 더 있습니다");
    expect(read(9)).toContain("뒤가 더 있습니다");
  });

  test("서술 답이 많으면 잘라 내고 남은 수를 알린다", () => {
    const many = Array.from({ length: 20 }, (_, index) => ({ _respondent: `s${index}`, _respondentName: `학생${index}`, data: { c: `답 ${index}` } }));
    const text = digestResponses({ form, rows: many }).lines.join("\n");
    expect(text).toContain("나머지 8개는 생략");
    const one = digestResponses({ form, rows: many, question: 3 }).lines.join("\n");
    expect(one).not.toContain("생략");
  });
});

describe("read_form_responses", () => {
  const ctx = (extra = {}) => ({
    academyId: "academy",
    user: { _id: "teacher", academyId: "academy", auth: "member" },
    registration: { role: "teacher" },
    academy: { aiEnabled: true },
    school: { _id: "school" },
    seasonId: "season",
    ...extra,
  });
  const pairs = { visible: [{ form, board: { _id: "b1", name: "2학년 과학" } }], hiddenClass: [] };

  test("활동 이름으로 찾아 화면 응답 API의 행을 센다", async () => {
    const calls = [];
    const out = await readFormResponses.handler(
      ctx({
        deps: {
          readableFormPairs: async (args) => (calls.push(args), pairs),
          findSheetRows: async (req, res) => res.status(200).send({ rows }),
        },
      }),
      { activity: "광합성" }
    );
    expect(calls[0].includeDrafts).toBe(true);
    expect(out.summary).toContain("「2학년 과학」 보드의 「광합성 퀴즈」 제출 응답 3명입니다.");
    expect(out.summary).toContain("광합성 2명(67%)");
    expect(out.respondents).toBe(3);
  });

  test("이름이 없으면 지금 화면의 활동을 쓰고, 화면에도 없으면 이름을 달라고 한다", async () => {
    const deps = { readableFormPairs: async () => pairs, findSheetRows: async (req, res) => res.status(200).send({ rows: [] }) };
    const onPage = await readFormResponses.handler(ctx({ deps, pageContext: { formId: "f1" } }), {});
    expect(onPage.summary).toContain("아직 제출된 응답이 없습니다");
    expect(onPage.summary).not.toContain("비공개");
    const draft = { visible: [{ ...pairs.visible[0], form: { ...form, isDraft: true } }], hiddenClass: [] };
    const hidden = await readFormResponses.handler(ctx({ deps: { ...deps, readableFormPairs: async () => draft } }), { activity: "광합성" });
    expect(hidden.summary).toContain("비공개 활동이라 학생에게 아직 보이지 않습니다");
    const none = await readFormResponses.handler(ctx({ deps }), {});
    expect(none.error).toContain("activity에 활동 이름");
  });

  test("활동 안내문에 적힌 규칙도 함께 준다", async () => {
    const guided = { visible: [{ ...pairs.visible[0], form: { ...form, description: "<p>날짜와 사유를 적으세요.</p><p>정기고사 기간에는 신청할 수 없습니다.</p>" } }], hiddenClass: [] };
    const deps = { readableFormPairs: async () => guided, findSheetRows: async (req, res) => res.status(200).send({ rows }) };
    const out = await readFormResponses.handler(ctx({ deps }), { activity: "광합성" });
    expect(out.summary).toContain("활동 안내문: 날짜와 사유를 적으세요. 정기고사 기간에는 신청할 수 없습니다.");
  });

  test("#1246 응답을 읽을 때 제출 현황(제출·미제출 명단)을 같은 셈으로 함께 준다", async () => {
    const formStatus = async () => ({ total: 3, submittedCount: 0, missingCount: 3, missingNames: ["홍길동01", "홍길동02", "사랑16"] });
    const deps = { readableFormPairs: async () => pairs, findSheetRows: async (req, res) => res.status(200).send({ rows: [] }), formStatus };
    const out = await readFormResponses.handler(ctx({ deps }), { activity: "광합성" });
    expect(out.summary).toContain("아직 제출된 응답이 없습니다");
    expect(out.summary).toContain("제출 현황(대상 3명): 제출 0명 · 미제출 3명: 홍길동01, 홍길동02, 사랑16.");
    const some = await readFormResponses.handler(
      ctx({ deps: { ...deps, findSheetRows: async (req, res) => res.status(200).send({ rows }), formStatus: async () => ({ total: 3, submittedCount: 3, missingCount: 0 }) } }),
      { activity: "광합성" }
    );
    expect(some.summary).toContain("제출 현황(대상 3명): 제출 3명 · 미제출 없음.");
  });

  test("#1246 재검증: 응답 대상이 0명이면 미응답자가 없다는 사실과 직접 낸 사람을 준다", async () => {
    const formStatus = async () => ({ total: 0, submittedCount: 0, missingCount: 0, noTargets: true, outsideCount: 1, outsideNames: ["관리자뮤즈"] });
    const deps = { readableFormPairs: async () => pairs, findSheetRows: async (req, res) => res.status(200).send({ rows }), formStatus };
    const out = await readFormResponses.handler(ctx({ deps }), { activity: "광합성" });
    expect(out.summary).toContain("응답 대상 0명");
    expect(out.summary).toContain("미응답자는 없습니다");
    expect(out.summary).toContain("관리자뮤즈");
    const plain = await readFormResponses.handler(
      ctx({ deps: { ...deps, formStatus: async () => ({ total: 0, submittedCount: 0, missingCount: 0 }) } }),
      { activity: "광합성" }
    );
    expect(plain.summary).not.toContain("제출 현황");
  });

  test("응답이 없어도 퀴즈의 채점 기준(정답·배점)은 준다(2026-12-12 햇살중: 기준을 알 수 없다고 답함)", async () => {
    const quiz = {
      ...form,
      _id: "fq",
      title: "광합성 단원 확인 퀴즈",
      isDraft: true,
      settings: { quizMode: true },
      fields: [{ key: "a", type: "radio", label: "광합성이 일어나는 곳", options: ["엽록체", "미토콘드리아"], correctAnswer: "엽록체", points: 4 }],
    };
    const copy = { ...quiz, _id: "fq2", title: "광합성 단원 확인 퀴즈 (복사)" };
    const deps = {
      readableFormPairs: async () => ({ visible: [{ form: quiz, board: { _id: "b1", name: "2학년 과학" } }, { form: copy, board: { _id: "b1", name: "2학년 과학" } }], hiddenClass: [] }),
      countSubmittedRows: async () => 0,
      findSheetRows: async (req, res) => res.status(200).send({ rows: [] }),
    };
    const many = await readFormResponses.handler(ctx({ deps }), { activity: "광합성 퀴즈" });
    // 원본과 그 복사본뿐이면 되묻지 않고 원본을 읽는다(2026-12-12 재측정 quiz-grading-setup).
    expect(many.summary).toContain("이름이 맞는 원본을 읽었습니다: 「2학년 과학/광합성 단원 확인 퀴즈」(비공개) 응답 0개");
    expect(many.summary).toContain("채점 기준(응답과 상관없이 활동에 정해진 값)");
    expect(many.summary).toContain("정답: 엽록체");
    expect(many.summary).toContain("4점");
    const one = await readFormResponses.handler(ctx({ deps: { ...deps, readableFormPairs: async () => ({ visible: [{ form: quiz, board: { _id: "b1", name: "2학년 과학" } }], hiddenClass: [] }) } }), { activity: "광합성 퀴즈" });
    expect(one.summary).toContain("정답: 엽록체");
    // 채점이 없는 활동에는 붙이지 않는다.
    const survey = { visible: [{ form: { ...form, settings: {} }, board: { _id: "b1", name: "2학년 과학" } }], hiddenClass: [] };
    const plain = await readFormResponses.handler(ctx({ deps: { ...deps, readableFormPairs: async () => survey } }), { activity: "광합성" });
    expect(plain.summary).not.toContain("채점 기준");
  });

  test("다른 선생님 수업의 활동은 볼 수 없다고 말한다", async () => {
    const deps = {
      readableFormPairs: async () => ({ visible: [], hiddenClass: pairs.visible }),
      findSheetRows: async () => {
        throw new Error("불리면 안 됨");
      },
    };
    const out = await readFormResponses.handler(ctx({ deps }), { activity: "광합성 퀴즈" });
    expect(out.error).toContain("다른 선생님 수업");
  });

  test("이름이 비슷한 활동이 여럿이면 응답 수로 좁힌다", async () => {
    const copy = { ...form, _id: "f2", title: "광합성 퀴즈 (복사)", isDraft: true };
    const both = { visible: [pairs.visible[0], { form: copy, board: { _id: "b1", name: "2학년 과학" } }], hiddenClass: [] };
    const reads = [];
    const deps = (counts) => ({
      readableFormPairs: async () => both,
      countSubmittedRows: async (f) => counts[f._id],
      findSheetRows: async (req, res) => (reads.push(req.query.form), res.status(200).send({ rows })),
    });
    const one = await readFormResponses.handler(ctx({ deps: deps({ f1: 3, f2: 0 }) }), { activity: "광합성" });
    expect(reads).toEqual(["f1"]);
    expect(one.summary).toContain("제출 응답이 있는 것은 「2학년 과학/광합성 퀴즈」 하나라 그것을 읽었습니다");
    expect(one.summary).toContain("제출 응답 3명");
    const none = await readFormResponses.handler(ctx({ deps: deps({ f1: 0, f2: 0 }) }), { activity: "광합성" });
    expect(none.error).toBeUndefined();
    expect(none.summary).toContain("이름이 맞는 원본을 읽었습니다: 「2학년 과학/광합성 퀴즈」 응답 0개. 복사본: 「2학년 과학/광합성 퀴즈 (복사)」(비공개) 응답 0개.");
    const two = await readFormResponses.handler(ctx({ deps: deps({ f1: 3, f2: 2 }) }), { activity: "광합성" });
    expect(two.error).toContain("응답이 있는 것: 「2학년 과학/광합성 퀴즈」 3개, 「2학년 과학/광합성 퀴즈 (복사)」(비공개) 2개");
    expect(reads).toEqual(["f1", "f1"]);
  });

  test("줄여 부른 이름도 낱말이 모두 들어 있으면 찾고, 못 찾으면 볼 수 있는 활동 이름을 준다", async () => {
    expect(titlesMatch("광합성 단원 확인 퀴즈", "광합성 퀴즈")).toBe(true);
    expect(titlesMatch("광합성 단원 확인 퀴즈", "호흡 퀴즈")).toBe(false);
    expect(titlesMatch("광합성 단원 확인 퀴즈", "퀴즈")).toBe(true);
    const long = { visible: [{ form: { ...form, title: "광합성 단원 확인 퀴즈" }, board: { _id: "b1", name: "2학년 과학" } }], hiddenClass: [] };
    const deps = { readableFormPairs: async () => long, findSheetRows: async (req, res) => res.status(200).send({ rows }) };
    const found = await readFormResponses.handler(ctx({ deps }), { activity: "광합성 퀴즈" });
    expect(found.summary).toContain("「광합성 단원 확인 퀴즈」 제출 응답 3명");
    const missing = await readFormResponses.handler(ctx({ deps }), { activity: "호흡 실험" });
    expect(missing.code).toBe("NOT_FOUND");
    expect(missing.error).toContain("볼 수 있는 활동: 「2학년 과학/광합성 단원 확인 퀴즈」");
  });

  test("이벤트 실행과 보드 일이 아닌 턴에는 내놓지 않는다", () => {
    expect(readFormResponses.include({})).toBe(true);
    expect(readFormResponses.include({ boardWork: false })).toBe(false);
    expect(readFormResponses.include({ includeTriggerTool: true })).toBe(false);
  });
});

describe("같은 사람의 응답이 여럿일 때 응답 번호(#2753)", () => {
  test("이름 옆에 번호를 붙이고, 번호로 고르는 법을 알린다", () => {
    const f = { fields: [{ _id: "q", type: "textarea", label: "답" }] };
    const rows = [
      { _id: "a".repeat(18) + "000007", _respondentName: "엄다은", data: { q: "7" } },
      { _id: "a".repeat(18) + "000008", _respondentName: "엄다은", data: { q: "8" } },
      { _id: "b".repeat(24), _respondentName: "김하준", data: { q: "9" } },
    ];
    const out = digestResponses({ form: f, rows });
    const text = out.lines.join("\n");
    expect(text).toContain("엄다은(응답 r000007): 7");
    expect(text).toContain("- 김하준: 9");
    expect(text).toContain("응답 번호(r…)");
  });
});

describe("평가 활동의 채점 결과(#2847)", () => {
  const graded = {
    settings: { assessmentMode: true },
    rubrics: [{ id: "r1", title: "이해", levels: [{ id: "l3", label: "우수", points: 3 }, { id: "l1", label: "노력", points: 1 }] }],
    fields: [{ _id: "q1", type: "textarea", label: "물의 화학식", gradingMethod: "rubric", rubricIds: ["r1"] }],
  };
  const row = (name, assessment) => ({ _id: `${"a".repeat(23)}${name.length}`, _respondentName: name, data: { q1: "답", ...(assessment ? { _assessment: assessment } : {}) } });
  const done = { byField: { q1: { score: 3, max: 3, levelLabel: "우수", byRubric: { r1: { levelId: "l3", levelLabel: "우수" } } } }, final: { status: "finalized", score: 3, max: 3 } };

  test("확정 점수와 수준을 사람마다 주고, 채점 전은 채점 전이라고 한다", () => {
    const text = resultLines(graded, [row("가온", done), row("나래솔")]).join("\n");
    expect(text).toMatch(/가온 · 응답 \S+ · 확정 3\/3점: 1번 3\/3점\(우수\)/);
    expect(text).toMatch(/나래솔 · 응답 \S+ · 채점 전$/);
  });

  test("평가 활동이 아니면 싣지 않는다", () => {
    expect(resultLines({ ...graded, settings: {} }, [row("가온", done)])).toEqual([]);
  });
});
