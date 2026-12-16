import { PENDING_CARD_STEP, dropCardTags, pendingTense } from "../pendingCard.js";

const run = (result) => PENDING_CARD_STEP.run({ result }).result.text;

describe("확인 카드를 누르기 전의 답(#1238 #1260)", () => {
  test("기록에 붙는 카드 결과 줄을 답에서 뺀다", () => {
    expect(dropCardTags("이름을 바꿨습니다. [확인 카드: 사용자가 눌러 반영함]")).toBe("이름을 바꿨습니다.");
    expect(dropCardTags("[확인 카드: 사용자가 눌러 반영함]\n\n\n\n다음 단계입니다.")).toBe("다음 단계입니다.");
    expect(dropCardTags("[확인 카드] 아래 확인 카드를 누르면 저장됩니다.")).toBe("아래 확인 카드를 누르면 저장됩니다.");
    expect(dropCardTags("카드 없음")).toBe("카드 없음");
  });

  test("끝난 일처럼 말한 문장을 카드를 누르면 할 말로 바꾼다", () => {
    expect(pendingTense("「12R 임시양식」을 보관했습니다. 목록에서 다시 복원할 수 있습니다.")).toEqual({
      text: "「12R 임시양식」을 보관합니다. 목록에서 다시 복원할 수 있습니다.",
      changed: true,
    });
    expect(pendingTense("제목을 바꿨습니다.").text).toBe("제목을 바꿉니다.");
    expect(pendingTense("일정이 수정되었습니다.").text).toBe("일정이 수정됩니다.");
  });

  test("앞 카드가 이미 한 일과 읽기 결과는 그대로 둔다", () => {
    const text = "앞 단계에서 글을 저장했습니다. 지금은 공개로 바꿨습니다.";
    expect(pendingTense(text).text).toBe("앞 단계에서 글을 저장했습니다. 지금은 공개로 바꿉니다.");
    expect(pendingTense("목록을 확인했습니다.  두 칸 띄움.")).toEqual({ text: "목록을 확인했습니다.  두 칸 띄움.", changed: false });
  });

  test("카드가 뜬 턴이면 시제를 고치고 카드를 누르면 반영된다고 붙인다", () => {
    const confirmation = { title: "양식 보관" };
    expect(run({ text: "「시간표」를 보관했습니다.", confirmation })).toBe("「시간표」를 보관합니다.\n\n아래 확인 카드를 누르면 반영됩니다.");
    expect(run({ text: "확인 카드를 누르면 「시간표」를 보관합니다.", confirmation })).toBe("확인 카드를 누르면 「시간표」를 보관합니다.");
  });

  test("카드가 없는 턴은 카드 결과 줄만 뺀다", () => {
    expect(run({ text: "「시간표」를 보관했습니다. [확인 카드: 사용자가 눌러 반영함]" })).toBe("「시간표」를 보관했습니다.");
  });

  test("목록에 없는 쓰기 낱말도 고치고, 읽기·부정은 둔다(#1238 13라운드)", () => {
    expect(pendingTense("리마인더 「13R 리마인더」를 완료 처리했습니다.").text).toBe("리마인더 「13R 리마인더」를 완료 처리합니다.");
    expect(pendingTense("「13R 사본」을 보관 했습니다.").text).toBe("「13R 사본」을 보관 합니다.");
    expect(pendingTense("일정을 취소했어요.").text).toBe("일정을 취소해요.");
    expect(pendingTense("그 양식을 찾지 못했습니다.").changed).toBe(false);
    expect(pendingTense("목록을 다시 확인했습니다.").changed).toBe(false);
    expect(pendingTense("두 가지를 비교 분석했습니다.").changed).toBe(false);
    expect(pendingTense("「끝」을 되돌렸습니다.").text).toBe("「끝」을 되돌립니다.");
  });
});

describe("카드가 없는 턴에 카드를 누르라고 한 답 (#1376)", () => {
  const run = (text, { steps = [], issued = false } = {}) =>
    PENDING_CARD_STEP.run({ result: { text, steps } }, { writeTools: new Set(["write_post"]), writeTurn: { issued } }).result.text;
  it("저장했다며 카드를 누르라고 하면 없는 카드 말을 빼고 저장하지 않았다고 알린다", () => {
    const out = run("'[피클 시험] 24R 문서' 글을 비공개 초안으로 작성했습니다. 확인 카드를 누르면 저장됩니다.");
    expect(out).not.toContain("누르면 저장됩니다");
    expect(out).toContain("아직 저장하지 않았습니다");
    expect(out).not.toContain("작성했습니다");
  });
  it("쓰기 도구를 부른 턴의 카드 말도 뺀다", () => {
    expect(run("어느 보드인지 몰라요. 확인 카드를 눌러 주세요.", { steps: [{ name: "write_post", status: "done" }] })).toContain("아직 저장하지 않았습니다");
  });
  it("쓰는 법을 묻는 답·앞 카드를 가리키는 답·카드가 뜬 턴은 그대로", () => {
    expect(run("Alter는 확인 카드를 누르면 저장돼요.")).toBe("Alter는 확인 카드를 누르면 저장돼요.");
    expect(run("위 확인 카드를 누르면 반영됩니다.")).toBe("위 확인 카드를 누르면 반영됩니다.");
    expect(run("아래 확인 카드를 누르면 저장됩니다.", { issued: true })).toBe("아래 확인 카드를 누르면 저장됩니다.");
  });
});

// #1485: 「방금 만든 보드에」의 「방금」은 보드를 꾸밀 뿐인데, 앞 일을 말하는 문장으로 보고 카드 대기 중 완료형을 그대로 두었다.
describe("앞 말이 이름만 꾸미는 문장", () => {
  test("「방금 만든 보드에 … 만들었습니다」는 카드 대기 말투로 고친다", () => {
    const { text, changed } = pendingTense("방금 만든 보드에 객관식 활동 「39R 객관식」을 비공개로 만들었습니다.");
    expect(changed).toBe(true);
    expect(text).toBe("방금 만든 보드에 객관식 활동 「39R 객관식」을 비공개로 만듭니다.");
    expect(pendingTense("앞 단계에서 만든 글을 공개했습니다.").text).toBe("앞 단계에서 만든 글을 공개합니다.");
  });

  test("앞 일을 말하는 문장은 그대로 둔다", () => {
    expect(pendingTense("방금 「39R 단답」을 만들었습니다.").changed).toBe(false);
    expect(pendingTense("앞 단계에서 「39R 보드」를 만들었습니다.").changed).toBe(false);
    expect(pendingTense("이미 저장했습니다.").changed).toBe(false);
  });
});
