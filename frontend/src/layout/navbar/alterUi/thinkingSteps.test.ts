import { foldLegacyThinking, foldStep, keptSteps, shownSteps, TThinkingStep } from "./thinkingSteps";

const fold = (steps: TThinkingStep[]) => steps.reduce<TThinkingStep[]>(foldStep, []);

describe("생각 과정 줄 합치기(한 단계는 한 줄)", () => {
  it("도구 결과 줄이 같은 도구의 진행 중 줄 자리를 바꾸고, 잠깐 줄은 다음 줄이 오면 빠진다", () => {
    const list = fold([
      { text: "설정 확인 중...", transient: true },
      { text: "업무 도구 여는 중…", key: "tool:open", open: true },
      { text: "일정 조회 중…", key: "tool:cal", open: true },
      { text: "업무 도구 열기: 「일정」 도구를 열었습니다.", key: "tool:open" },
    ]);
    expect(shownSteps(list)).toEqual(["업무 도구 열기: 「일정」 도구를 열었습니다.", "일정 조회 중…"]);
  });

  it("작업 중에는 마지막 잠깐 줄을 보이되 답과 함께 남기지는 않는다", () => {
    const list = fold([
      { text: "재시작을 기다리는 중" },
      { text: "요청을 확인하는 중...", transient: true },
    ]);
    expect(shownSteps(list)).toEqual(["재시작을 기다리는 중", "요청을 확인하는 중..."]);
    expect(keptSteps(list)).toEqual(["재시작을 기다리는 중"]);
  });

  it("결과 줄은 이미 끝난 같은 도구 줄을 바꾸지 않는다", () => {
    const list = fold([
      { text: "가: 1건", key: "tool:a" },
      { text: "가: 2건", key: "tool:a" },
    ]);
    expect(shownSteps(list)).toEqual(["가: 1건", "가: 2건"]);
  });
});

describe("foldLegacyThinking (예전에 저장된 생각 과정)", () => {
  it("진행 중 줄 바로 뒤에 결과 줄이 오면 진행 중 줄을 빼고, 예전 잠깐 줄도 뺀다", () => {
    expect(
      foldLegacyThinking([
        "설정 확인 중...",
        "요청을 확인하는 중...",
        "만들기 준비 중…",
        "만들기: 요청한 기능을 찾지 못했습니다",
        "업무 도구 여는 중…",
        "업무 도구 열기: 「일정」 도구를 열었습니다.",
        "문서 작성 확인 중…",
        "문서 작성: 「테트리스 게임」 4,686자 작성",
        "검토 · 규칙 검사 통과",
      ])
    ).toEqual([
      "만들기: 요청한 기능을 찾지 못했습니다",
      "업무 도구 열기: 「일정」 도구를 열었습니다.",
      "문서 작성: 「테트리스 게임」 4,686자 작성",
      "검토 · 규칙 검사 통과",
    ]);
  });

  it("짝이 없는 단계 메시지와 끝에 남은 진행 중 줄은 그대로 둔다", () => {
    expect(foldLegacyThinking(["검색 SQL을 작성하는 중...", "검색 결과를 정리하는 중...", "일정 조회 중…"])).toEqual([
      "검색 SQL을 작성하는 중...",
      "검색 결과를 정리하는 중...",
      "일정 조회 중…",
    ]);
  });

  it("예전 잠깐 줄만 있으면 그 줄을 남긴다", () => {
    expect(foldLegacyThinking(["설정 확인 중..."])).toEqual(["설정 확인 중..."]);
  });
});
