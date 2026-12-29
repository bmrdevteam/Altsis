import tool from "../defs/searchProductGuide.tool.js";

// 실제 제품 안내 문서로 잰다. 주제를 잘못 잡으면 맞는 안내를 "언급"으로 보고 "이 기능을 다룬 안내 없음"이라 답하거나
// 다른 기능 안내를 근거로 삼았다(2026-12-11 4차 측정: 학생 기록 위치).
const ask = (query, auth = "member") =>
  tool.handler({ user: { auth }, isSchoolManager: auth === "manager" }, { query });
const covering = (result) => result.hits.filter((hit) => !hit.onlyMentioned).map((hit) => hit.title);

describe("안내 검색은 묻는 기능의 안내를 찾는다", () => {
  test.each([
    ["생활기록부 작성", "member", "학생 기록"],
    ["생활기록부 작성", "manager", "학생 기록"],
    ["생활기록부는 어디서 써요", "member", "학생 기록"],
    ["강의계획서 쓰는 법", "member", "수업 관리"],
    ["시간표 바꾸기", "member", "수업 관리"],
    ["알림 끄기", "member", "알림"],
    ["Alter 알림 끄는 법", "member", "알림"],
    ["비밀번호 바꾸기", "manager", "설정"],
    ["다크 모드", "member", "설정"],
    ["결재선 설정", "member", "결재"],
    ["출석 확인 알려 줘", "member", "출석부"],
    ["드라이브에서 지운 파일", "member", "드라이브와 외부 공유"],
  ])("%s (%s) → %s", async (query, auth, title) => {
    const result = await ask(query, auth);
    expect(result.summary).not.toBe("이 기능을 다룬 안내 없음");
    expect(covering(result)).toContain(title);
    // 그 기능을 다룬 안내가 지나가는 언급보다 앞에 온다.
    expect(result.hits[0].onlyMentioned).toBeUndefined();
  });

  test("안내가 다루지 않는 기능은 다룬 안내가 없다고 한다", async () => {
    expect((await ask("화상회의 하는 법")).summary).toBe("이 기능을 다룬 안내 없음");
    expect((await ask("급식 식단 알려 줘")).summary).toBe("이 기능을 다룬 안내 없음");
  });
});
