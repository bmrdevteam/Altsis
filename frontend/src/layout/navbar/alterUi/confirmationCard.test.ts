import { confirmationBusyLine, confirmationCardState, confirmationDetails, confirmationIsDanger, confirmationStallMs, confirmationWaitTries } from "./confirmationCard";

describe("confirmation cards", () => {
  const card = {
    id: "abc",
    stage: "propose",
    status: "pending",
    expiresAt: "2026-10-20T00:00:00.000Z",
  };

  test("a pending proposal can proceed", () => {
    expect(confirmationCardState(card, Date.parse("2026-10-19T00:00:00.000Z"))).toBe("pending");
  });

  test("an expired card asks for a new confirmation", () => {
    expect(confirmationCardState(card, Date.parse("2026-10-21T00:00:00.000Z"))).toBe("expired");
  });

  test("a spent card cannot run again", () => {
    expect(confirmationCardState({ ...card, status: "consumed" })).toBe("consumed");
  });

  test("a cancelled card does not offer proceed again", () => {
    expect(confirmationCardState({ ...card, status: "cancelled" })).toBe("cancelled");
  });

  test("before_apply is the editor step", () => {
    expect(
      confirmationCardState({ ...card, stage: "before_apply" }, Date.parse("2026-10-19T00:00:00.000Z"))
    ).toBe("apply");
  });

  test("field tables keep only drawable rows and mark deletes (#706)", () => {
    const withTable = {
      ...card,
      details: [
        { danger: true, fields: [{ label: "일정명", value: "회의" }, { label: "깨짐" } as never] },
        { fields: [] },
      ],
    };
    expect(confirmationDetails(withTable)).toEqual([{ danger: true, fields: [{ label: "일정명", value: "회의" }] }]);
    expect(confirmationIsDanger(withTable)).toBe(true);
    expect(confirmationDetails(card)).toEqual([]);
  });
});

describe("confirmationBusyLine (#1159 35R)", () => {
  it("스킬 초안 카드는 1~2분을 말하고 30초를 약속하지 않는다", () => {
    const line = confirmationBusyLine({ id: "c", skillId: "record-form", title: "기록 양식" } as any);
    expect(line).toContain("1~2분");
    expect(line).not.toContain("30초");
  });
  it("쓰기 도구 카드는 저장 중이라고만 한다", () => {
    expect(confirmationBusyLine({ id: "c", skillId: "manage_record_form", title: "기록 항목 만들기" } as any)).toBe(
      "기록 항목 만들기 작업을 저장하는 중이에요."
    );
  });
});

describe("confirmationWaitTries (#753)", () => {
  it("쓰기 카드는 게이트웨이가 끊어도 잠깐만 기다리고, 초안 스킬 카드만 오래 기다린다", () => {
    expect(confirmationWaitTries({ id: "a", stage: "before_execute", skillId: "write_post" }, true)).toBe(3);
    expect(confirmationWaitTries({ id: "b", stage: "before_execute", skillId: "draft" }, true)).toBe(24);
    expect(confirmationWaitTries({ id: "c", stage: "before_execute", skillId: "draft" }, false)).toBe(3);
  });
});

describe("이미지 생성 카드", () => {
  const card = { id: "i", stage: "before_execute", skillId: "generate_image", title: "이미지 생성" };
  it("이름에 밑줄이 있어도 45초에 끊지 않고 오래 기다린다", () => {
    expect(confirmationStallMs(card, "proceed")).toBeGreaterThan(120_000);
    expect(confirmationWaitTries(card, true)).toBe(24);
    expect(confirmationBusyLine(card)).toContain("그림");
  });
  it("누른 카드의 일이 아직 끝나지 않았으면 끝난 카드로 보지 않는다", () => {
    expect(confirmationCardState({ ...card, status: "consumed", unfinished: "running" })).toBe("running");
    expect(confirmationCardState({ ...card, status: "consumed", unfinished: "unknown" })).toBe("unknown");
  });
});
