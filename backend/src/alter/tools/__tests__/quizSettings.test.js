import { getSetting, matchSettings } from "../lib/settingsCatalog.js";

const fakeTarget = (settings) => {
  const form = { settings, markModified: () => {}, save: async () => {} };
  return { kind: "activity", id: "f1", label: "광합성 확인 퀴즈", form, board: { _id: "b1" } };
};

describe("퀴즈 공개 설정", () => {
  it("말로 정답·점수 공개와 틀린 표시를 찾는다", () => {
    expect(matchSettings("정답 공개를 마감 뒤로")[0].id).toBe("activity.answerReveal");
    expect(matchSettings("점수 공개 안 하게")[0].id).toBe("activity.scoreReveal");
    expect(matchSettings("틀린 표시 꺼 줘")[0].id).toBe("activity.showWrongMarks");
  });

  it("공개 시점 말을 알아듣는다", () => {
    const s = getSetting("activity.answerReveal");
    expect(s.parse("마감 뒤").value).toBe("afterDeadline");
    expect(s.parse("마감되면").value).toBe("afterDeadline");
    expect(s.parse("바로").value).toBe("immediately");
    expect(s.parse("제출하면 바로").value).toBe("immediately");
    expect(s.parse("공개 안 함").value).toBe("never");
    expect(s.parse("안 보이게").value).toBe("never");
    expect(s.parse("내일").error).toBeTruthy();
    expect(s.show("afterDeadline")).toBe("마감 뒤 공개");
  });

  it("저장된 값이 없으면 활동 화면과 같은 기본값을 읽는다", () => {
    const t = fakeTarget({ quizMode: true });
    expect(getSetting("activity.answerReveal").read({}, t)).toBe("afterDeadline");
    expect(getSetting("activity.scoreReveal").read({}, t)).toBe("immediately");
    expect(getSetting("activity.showWrongMarks").read({}, t)).toBe(true);
  });

  it("퀴즈가 아닌 활동에는 막고, 퀴즈에는 다른 공개 값을 지키며 하나만 바꾼다", async () => {
    const s = getSetting("activity.answerReveal");
    expect(s.check({}, fakeTarget({ quizMode: false }))).toContain("퀴즈 모드인 활동이 아니라서");
    const t = fakeTarget({ quizMode: true, quizSettings: { scoreReveal: "never" } });
    expect(s.check({}, t)).toBe("");
    await s.apply({}, t, "immediately");
    expect(t.form.settings.quizSettings).toEqual({ scoreReveal: "never", answerReveal: "immediately", showWrongMarks: true });
  });
});

describe("퀴즈 공개 설정은 줄인 말로도 찾는다", () => {
  it("'정답은 마감 뒤에 보이게'", () => {
    expect(matchSettings("광합성 퀴즈 정답은 마감 뒤에 보이게 해 줘")[0].id).toBe("activity.answerReveal");
    expect(matchSettings("퀴즈 점수는 바로 보여 줘")[0].id).toBe("activity.scoreReveal");
    expect(matchSettings("정답은 마감 뒤에 보이게").map((s) => s.id)).toContain("activity.answerReveal");
  });
});
