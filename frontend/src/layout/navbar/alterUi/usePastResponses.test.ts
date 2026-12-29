import { pastResponsesContext, pastResponsesLabel, pastResponsesShown } from "./usePastResponses";
import { buildPrepSummaryParts } from "./draftUi";

// 2026-12-22: 응답 초안이 내가 전에 낸 응답을 참고한다. 계획 카드 한 줄과 끄기.
const past = (count: number, use: boolean) => ({ count, use, setUse: () => undefined });

describe("지난 응답 참고", () => {
  test("끄면 초안 요청에 noPastResponses를 붙인다(참고할 응답이 있을 때만)", () => {
    expect(pastResponsesContext(past(3, false))).toEqual({ noPastResponses: true });
    expect(pastResponsesContext(past(3, true))).toEqual({});
    expect(pastResponsesContext(past(0, false))).toEqual({});
  });

  test("계획 카드 한 줄에 「지난 응답 N건」이 들어가고, 끄면 빠진다", () => {
    expect(pastResponsesLabel(2)).toBe("지난 응답 2건");
    const parts = (p: ReturnType<typeof past>) =>
      buildPrepSummaryParts({ prepKind: "form-response", formResponseFieldCount: 4, formResponsePastCount: pastResponsesShown(p) } as Parameters<typeof buildPrepSummaryParts>[0]);
    expect(parts(past(3, true))).toContain("지난 응답 3건");
    expect(parts(past(3, false)).join(" ")).not.toContain("지난 응답");
  });
});
