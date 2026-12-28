import { setStorageAccount } from "./accountStorage";
import { evalDraftPath, stashEvalDraft, takeEvalDraft } from "./alterPendingEvalDraft";

describe("평가 초안 맡겨 두기", () => {
  beforeEach(() => {
    sessionStorage.clear();
    setStorageAccount("teacher");
  });
  afterEach(() => setStorageAccount(null));

  it("맡긴 사람만 꺼낸다", () => {
    expect(stashEvalDraft({ syllabusId: "s1", csv: "x", fillEmptyOnly: true })).toBe(true);
    setStorageAccount("other");
    expect(takeEvalDraft("s1")).toBeNull();
    setStorageAccount("teacher");
    expect(takeEvalDraft("s1")?.csv).toBe("x");
  });

  it("같은 수업에서 한 번만 꺼낸다", () => {
    stashEvalDraft({ syllabusId: "s1", csv: "학년,이름,ID\r\n", fillEmptyOnly: true });
    expect(takeEvalDraft("s2")).toBeNull();
    expect(takeEvalDraft("s1")?.csv).toBe("학년,이름,ID\r\n");
    expect(takeEvalDraft("s1")).toBeNull();
  });

  it("오래된 초안은 버린다", () => {
    stashEvalDraft({ syllabusId: "s1", csv: "x", fillEmptyOnly: true });
    expect(takeEvalDraft("s1", Date.now() + 11 * 60 * 1000)).toBeNull();
  });

  it("평가 탭 주소", () => {
    expect(evalDraftPath("abc")).toBe(`/courses/mentoring/abc#${encodeURIComponent("평가")}`);
  });
});
