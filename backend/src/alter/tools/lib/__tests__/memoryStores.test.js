import { memoryPlace, memoryStoresNote, pickStore, saysSchoolStore } from "../memoryStores.js";

describe("기억 저장소 두 곳 (#1357 #1361)", () => {
  test("프롬프트 기억 칸은 비어도 두 저장소를 개수와 함께 싣는다", () => {
    const note = memoryStoresNote({ own: "", school: "", personal: 0, schoolCount: 0 });
    expect(note).toContain("개인 기억(나만 봄, 0개):\n- 없음");
    expect(note).toContain("학교 맥락(학교 관리자가 정함, 이 학교 사용자 모두에게 같음, 0개):\n- 없음");
    expect(note).toContain("학교 AI 라이브러리 자료는 기억이 아닙니다");
  });

  test("방금 저장한 개인 기억이 개수와 함께 실린다(새 대화에서 「없습니다」라던 것)", () => {
    const note = memoryStoresNote({ own: "- 금요일 오전 9시 조회", school: "", personal: 1, schoolCount: 0 });
    expect(note).toContain("개인 기억(나만 봄, 1개):\n- 금요일 오전 9시 조회");
  });

  test("실린 기억이 있으면 잊으라는 말에 지우기 카드를 만들라고 적고, 없으면 적지 않는다(#2749)", () => {
    expect(memoryStoresNote({ own: "- 금요일 오전 9시 조회", personal: 1, schoolCount: 0 })).toContain("action remove");
    expect(memoryStoresNote({ personal: 0, schoolCount: 0 })).not.toContain("action remove");
  });

  test("잘려 실린 기억은 전체 개수와 실린 개수를 함께 적고, 학교 맥락을 못 읽으면 그렇게 적는다", () => {
    const note = memoryStoresNote({ own: "- a\n- b", school: "", personal: 5, schoolCount: null });
    expect(note).toContain("5개, 아래는 최근 2개");
    expect(note).toContain("학교 맥락: 지금 학교 소속이 아니라 읽지 않았습니다.");
  });

  test("저장소: 모델이 고른 곳이 먼저, 비었으면 말에 학교 맥락이 있을 때만 학교 맥락", () => {
    const ask = "우리 학교 맥락에 '[피클 시험] 23R 학교 맥락: 금요일 오전 9시 조회' 저장해 줘";
    expect(saysSchoolStore(ask)).toBe(true);
    expect(pickStore(undefined, ask)).toBe("school");
    expect(pickStore("personal", ask)).toBe("personal");
    expect(pickStore(undefined, "회의는 오후 3시 이후라고 기억해 줘")).toBe("personal");
  });

  test("기억을 지우려는데 설정을 못 찾으면 기억 화면 바로가기를 준다", () => {
    const place = memoryPlace("방금 저장한 개인 기억 삭제해 줘");
    expect(place.links).toEqual([expect.objectContaining({ path: "/settings?tab=memory" })]);
    expect(memoryPlace("주말 안 보이게 해 줘")).toEqual({ line: "", links: [] });
  });
});
