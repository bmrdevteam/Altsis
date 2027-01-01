import { changeLine, editCheck, asksNewDoc, hedgeSentences, isDocEdit, priorDocFromHistory, renamedFrom, wantsInAnswer } from "../draftEdit.js";
import { lessonTimingGap } from "../docContracts.js";

const plan = ({ intro = 5, b1 = 8, b2 = 10, b3 = 15, close = 7, extra = "" } = {}) =>
  [
    "# 학교 주변 생태계 탐구",
    "| 단계 | 활동 | 시간 |",
    "|---|---|---|",
    `| 도입 | 지난 시간 화단 관찰 떠올리기 | ${intro}분 |`,
    `| 전개 1 | 관찰 기록 정리 | ${b1}분 |`,
    `| 전개 2 | 먹이 관계 그리기 | ${b2}분 |`,
    `| 전개 3 | 모둠 토의 | ${b3}분 |`,
    `| 정리 | 출구표 | ${close}분 |`,
    `## 도입 (${intro}분)`,
    "화단에서 찾은 12종, 운동장 8종을 떠올립니다.",
    `## 전개 1: 관찰 기록 정리 (${b1}분)`,
    `## 전개 2: 먹이 관계 그리기 (${b2}분)`,
    `## 전개 3: 모둠 토의 (${b3}분)`,
    `## 정리 (${close}분)`,
    extra,
    "## 평가",
    "관찰 기록을 근거로 먹이 관계를 설명하는가.",
  ].join("\n");

const history = (content) => [
  { role: "user", content: "수업 계획안 써 줘" },
  { role: "assistant", content: `썼어요.\n\n[작성한 문서「생태계 수업」. 사용자 화면의 카드에 있는 버튼: 크게 보기]\n${content}` },
];

describe("앞 문서 고치기", () => {
  const prior = priorDocFromHistory(history(plan()));
  const ask = "좋네. 전개 3 토의는 10분으로 줄이고 남는 5분은 정리 시간에 넣어 줘. 출구표 예시 답도 하나 넣어 주고";

  it("대화 기록에서 최근 문서를 읽는다", () => {
    expect(prior.title).toBe("생태계 수업");
    expect(prior.content).toContain("| 전개 3 | 모둠 토의 | 15분 |");
  });

  it("표와 단계 제목이 같은 시간을 두 번 적어도 한 번만 센다", () => {
    expect(lessonTimingGap(plan(), { schoolName: "시험용 햇살중학교" })).toBeNull();
  });

  it("고치기 요청을 알아본다", () => {
    expect(isDocEdit(ask, prior)).toBe(true);
    expect(isDocEdit("다른 문서로 새로 써 줘", prior)).toBe(false);
    expect(isDocEdit("고마워", prior, "생태계 수업")).toBe(true);
  });

  it("요청대로 옮기면 문제 없음", () => {
    const next = plan({ b3: 10, close: 12, extra: "출구표 예시 답: 화단의 거미가 줄면 진딧물이 늘 수 있어요." });
    const { changes, problems } = editCheck({ prior, content: next, request: ask });
    expect(problems).toEqual([]);
    expect(changeLine(changes)).toBe("앞 문서와 달라진 단계 시간: 전개 3 15→10분, 정리 7→12분.");
  });

  it("요청하지 않은 단계 시간이 바뀌거나 남는 시간이 다르면 알린다", () => {
    const next = plan({ b1: 5, b2: 8, b3: 10, close: 17 });
    const { problems } = editCheck({ prior, content: next, request: ask });
    expect(problems.join(" ")).toContain("정리: 요청대로면 12분인데 17분");
    expect(problems.join(" ")).toContain("전개 1: 요청하지 않았는데 8분 → 5분");
  });

  it("요청하지 않은 부분이 빠지거나 글이 크게 줄면 알린다", () => {
    const next = plan({ b3: 10, close: 12 }).replace(/## 평가[\s\S]*$/, "");
    const { problems } = editCheck({ prior, content: next, request: ask });
    expect(problems.join(" ")).toContain("「평가」 부분이 없어졌습니다");
  });

  it("시간을 말하지 않은 고치기에서는 시간이 그대로여야 한다", () => {
    const next = plan({ b2: 12, b3: 13 });
    const { problems } = editCheck({ prior, content: next, request: "출구표 예시 답 하나 넣어 줘" });
    expect(problems.length).toBe(2);
  });
});

describe("고치기가 아닌 말", () => {
  it("문서를 다른 곳에 옮기라는 말은 고치기로 보지 않는다", () => {
    const prior = { title: "안내문", content: "# 안내\n내용" };
    expect(isDocEdit("이거 보드 공지로 넣어 줘", prior)).toBe(false);
    expect(isDocEdit("둘째 문단 말투를 부드럽게 바꿔 줘", prior)).toBe(true);
  });
});

describe("고치기에서 확인되지 않은 점을 알리던 문장 (#714)", () => {
  const prior = {
    title: "다음 주 형사학·정보 A반 수업 준비안",
    content: [
      "# 다음 주 형사학·정보 A반 수업 준비안",
      "## 형사학 토론 수업",
      "- 모둠별 토론 30분",
      "(수업 준비를 위한 제안이며, 학교 지정 준비물 정보는 확인되지 않았습니다.)",
      "## 정보 A반 코딩 실습",
      "(구체적인 언어·프로그램 및 학교 장비 정보는 확인되지 않았으므로 사전 점검이 필요합니다.)",
      "시간 배분은 두 수업의 실제 교시 길이에 맞춘 초안입니다.",
    ].join("\n"),
  };
  const request = "방금 만든 준비안에서 모둠별 토론을 20분으로 줄이고, 남는 10분에 '배심원 역할극'을 넣어서 다시 문서로 만들어줘.";

  test("세 문장을 찾는다", () => {
    expect(hedgeSentences(prior.content)).toHaveLength(3);
  });

  test("말없이 빠지면 문제로 센다", () => {
    const content = prior.content
      .split("\n")
      .filter((line) => !/확인되지|초안입니다/.test(line))
      .join("\n")
      .replace("모둠별 토론 30분", "모둠별 토론 20분\n- 배심원 역할극 10분");
    const { problems } = editCheck({ prior, content, request });
    expect(problems.filter((p) => p.includes("확인되지 않은 점을 알리던 문장"))).toHaveLength(3);
  });

  test("그대로 두면 문제가 없다", () => {
    const content = prior.content.replace("모둠별 토론 30분", "모둠별 토론 20분\n- 배심원 역할극 10분");
    const { problems } = editCheck({ prior, content, request });
    expect(problems.some((p) => p.includes("확인되지 않은 점"))).toBe(false);
  });

  test("그 문구를 빼 달라고 했으면 문제가 아니다", () => {
    const content = prior.content.split("\n").filter((line) => !/확인되지|초안입니다/.test(line)).join("\n");
    const { problems } = editCheck({ prior, content, request: "확인되지 않았다는 안내 문구는 빼 줘" });
    expect(problems.some((p) => p.includes("확인되지 않은 점"))).toBe(false);
  });
});

test("빼 달라는 항목이 앞 문서에 없는데 다른 줄을 뺐으면 알린다(teacher 8차 tc-doc-keep-values)", () => {
  const prior = { title: "계획", content: "# 계획\n- **목적**: 진로 탐색\n- **장소**: 추후 안내" };
  const request = "날짜를 정하고 '기대 효과' 항목은 빼 줘";
  const lost = editCheck({ prior, content: "# 계획\n- **장소**: 추후 안내", request });
  expect(lost.problems.join()).toContain("「목적」 줄이 빠졌습니다");
  expect(editCheck({ prior, content: prior.content, request }).problems).toEqual([]);
});

test("제목 안의 「」도 제목이다: 고친 문서의 이름이 잘리지 않는다", () => {
  const title = "중2 과학 「전기와 자기」 단원 지필 문항 (정답·해설 포함)";
  const history = [{ role: "assistant", content: `만들었습니다.\n\n[작성한 문서「${title}」. 사용자 화면의 카드에 있는 버튼: 복사]\n# 문항\n1번 「전류」란?` }];
  expect(priorDocFromHistory(history)).toEqual({ title, content: "# 문항\n1번 「전류」란?" });
});

test("문서 뒤에 답에 바로 쓴 글이 열려 있으면 이어지는 고치기는 그 글이다(#2847 59묶음)", () => {
  const doc = { role: "assistant", content: "만들었습니다.\n\n[작성한 문서「학생자치회 규정」]\n# 학생자치회 규정\n\n제1조 목적" };
  const letter = { role: "assistant", content: `학부모님께\n${"자치회 활동을 안내드립니다. ".repeat(20)}` };
  const history = [{ role: "user", content: "규정을 문서로 정리해 줘" }, doc, { role: "user", content: "가정통신문으로 바꿔서 문서는 새로 만들지 말고 이 답에 바로 써 줘" }, letter];
  expect(priorDocFromHistory(history, "보낸 날짜도 넣어서 다시 써 줘")).toBeNull();
  expect(priorDocFromHistory([...history, { role: "user", content: "날짜도 넣어 줘" }, letter], "인사말을 줄여 줘")).toBeNull();
  expect(priorDocFromHistory(history, "규정에 제2조를 넣어 줘")?.title).toBe("학생자치회 규정");
  expect(priorDocFromHistory(history, "앞 문서에도 넣어 줘")?.title).toBe("학생자치회 규정");
  expect(priorDocFromHistory([history[0], doc, { role: "user", content: "누가 회장이야?" }, letter], "날짜도 넣어 줘")?.title).toBe("학생자치회 규정");
});

test("대화의 다른 문서도 가장 나중 판으로 함께 준다", () => {
  const doc = (title, body) => `[작성한 문서「${title}」]\n# ${title}\n${body}`;
  const history = [
    { role: "assistant", content: `됐습니다.\n\n${doc("수업안", "첫 판")}` },
    { role: "assistant", content: `고쳤습니다.\n\n${doc("수업안", "둘째 판")}` },
    { role: "assistant", content: `둘을 만들었습니다.\n\n${doc("형성평가", "5문항")}\n\n${doc("활동지", "빈칸")}` },
  ];
  const prior = priorDocFromHistory(history, "3번을 바꿔 줘");
  expect(prior.title).toBe("형성평가");
  expect(prior.others.map((one) => one.title)).toEqual(["활동지", "수업안"]);
  expect(prior.others[1].content).toContain("둘째 판");
  expect(priorDocFromHistory(history, "3번을 바꿔 줘", "활동지")).toMatchObject({ title: "활동지" });
});

test("문서를 나눠 달라는 말은 앞 문서 고치기가 아니다(ch-38a, #2847 67묶음)", () => {
  const prior = { title: "학사 일정표", content: "# 학사 일정표\n## 1학기\n## 2학기" };
  for (const text of ["1학기랑 2학기 문서를 따로 나눠 줘. 시험은 맨 위로 모으고.", "활동지와 형성평가는 별도의 새 문서로 해 줘", "문서를 둘로 나눠 줘"]) {
    expect(asksNewDoc(text)).toBe(true);
    expect(isDocEdit(text, prior)).toBe(false);
  }
  for (const text of ["문서에 학년을 따로 적어 줘", "전개를 둘로 나눠 줘", "문서에서 표를 두 개로 나눠 줘"]) expect(asksNewDoc(text)).toBe(false);
});

test("숫자로 시작하는 새 제목도 카드 이름이 된다. 번호 붙은 항목 제목은 아니다", () => {
  const prior = { title: "3학년 숲 체험 현수막 문구", content: "# 3학년 숲 체험 현수막 문구\n\n숲에서 만나요" };
  expect(renamedFrom({ title: prior.title, content: "# 3학년 과학관 체험 현수막 문구\n\n과학관에서 만나요" }, prior)).toBe("3학년 과학관 체험 현수막 문구");
  expect(renamedFrom({ title: prior.title, content: "## 1. 체험 문구\n\n과학관에서 만나요" }, prior)).toBe("");
});

test("「기말고사」에 든 「말고」는 문서를 만들지 말라는 말이 아니다", () => {
  expect(wantsInAnswer("기말고사 안내 문서 써 줘. 학생들이 낸 답에 맞춰서")).toBe(false);
  expect(wantsInAnswer("기말고사 문서는 만들지 말고 답에 바로 써 줘")).toBe(true);
});
