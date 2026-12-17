import { settingCandidateNote, settingFromArg, soleSetting } from "../lib/settingsCandidates.js";

describe("설정이 하나로 정해지면 찾기 단계 없이 카드", () => {
  test("학교 목표 기능은 하나뿐이라 id를 알린다", () => {
    expect(soleSetting("학교 목표 기능을 꺼 줘")?.id).toBe("school.goalsEnabled");
    expect(settingCandidateNote("학교 목표 기능을 꺼 줘")).toContain("change_setting으로 바로");
  });

  test("교사·학생 짝은 누구 것인지 물어야 해서 알리지 않는다", () => {
    expect(settingCandidateNote("이번 학기 수강신청 권한 열어 줘")).toBe("");
  });

  test("여럿이 맞거나 보드에도 같은 설정이 있으면 알리지 않는다", () => {
    expect(settingCandidateNote("광합성 퀴즈 정답 공개해 줘")).toBe("");
    expect(settingCandidateNote("보드 채팅 꺼 줘")).toBe("");
    expect(settingCandidateNote("Alter 답변 글씨 크기 좀 키워 줘")).toBe("");
  });
});

describe("change_setting의 setting 값 읽기(기준선 r10: 이름을 id 자리에 넣어 「없는 설정」)", () => {
  test("정확한 id·id 끝·이름이 하나로 맞으면 그 설정", () => {
    expect(settingFromArg("school.goalsEnabled")?.id).toBe("school.goalsEnabled");
    expect(settingFromArg("goalsEnabled")?.id).toBe("school.goalsEnabled");
    expect(settingFromArg("학교 목표 기능")?.id).toBe("school.goalsEnabled");
  });

  test("여럿이 맞거나 교사·학생 짝이면 정하지 않는다", () => {
    expect(settingFromArg("수강신청 권한")).toBeNull();
    expect(settingFromArg("없는설정")).toBeNull();
    expect(settingFromArg("")).toBeNull();
  });
});
