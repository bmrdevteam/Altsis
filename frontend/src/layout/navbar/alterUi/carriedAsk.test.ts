import {
  CARRIED_ASK_TTL_MS,
  rememberCarriedAsk,
  samePagePath,
  takeCarriedAsk,
} from "./carriedAsk";

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};

describe("carried ask across a link (#808)", () => {
  test("the form page reached from the link gets the original request once", () => {
    const s = memory();
    rememberCarriedAsk("/admin/forms/abc", "Muse 시험 신청 양식에 연락처 칸을 추가해줘", 1000, s);
    expect(takeCarriedAsk("/alt/dayeval/admin/forms/abc", 2000, s)).toBe(
      "Muse 시험 신청 양식에 연락처 칸을 추가해줘"
    );
    expect(takeCarriedAsk("/alt/dayeval/admin/forms/abc", 3000, s)).toBe("");
  });

  test("another page keeps it waiting, and an old one is dropped", () => {
    const s = memory();
    rememberCarriedAsk("/admin/forms/abc", "연락처 칸 추가", 0, s);
    expect(takeCarriedAsk("/alt/dayeval/calendar", 10, s)).toBe("");
    expect(takeCarriedAsk("/alt/dayeval/admin/forms/abc", CARRIED_ASK_TTL_MS + 1, s)).toBe("");
  });

  test("paths match with a school prefix, trailing slash or query", () => {
    expect(samePagePath("/admin/forms/abc", "/x/y/admin/forms/abc/")).toBe(true);
    expect(samePagePath("/admin/forms/abc?tab=1", "/x/admin/forms/abc")).toBe(true);
    expect(samePagePath("/admin/forms/abc", "/x/admin/forms/abcd")).toBe(false);
  });
});
