import { doneWriteClaims, saysNotFound, unbackedLookup, unbackedWrite } from "../unbackedLookup.js";

// #1189 13라운드: 도구를 부르지 않고 「학교 자료에서 찾지 못했습니다」라고 검색한 것처럼 답했다.
const tools = { search_school_data: { readOnly: true }, open_work: { readOnly: true }, manage_board: { readOnly: false } };
const byName = { has: (name) => name in tools, get: (name) => tools[name] };

describe("찾아보지 않고 없다고 한 답", () => {
  test("없다·못 한다는 말을 띄어쓰기와 상관없이 알아본다", () => {
    expect(saysNotFound("학교 자료와 제품 안내에서 주소나 링크를 찾지 못했습니다.")).toBe(true);
    expect(saysNotFound("조회할 수 있는 도구가 없어 안내해 드릴 수 없습니다.")).toBe(true);
    expect(saysNotFound("보드는 1개, 글은 27개입니다.")).toBe(false);
  });

  test("이번 턴에 읽기 도구를 부르지 않았으면 찾아보라고 되돌린다", () => {
    const text = "주소를 찾지 못했습니다.";
    expect(unbackedLookup({ text, called: new Set(), byName })[0].tool).toBe("search_school_data");
    expect(unbackedLookup({ text, called: new Set(["open_work", "manage_board"]), byName })).toHaveLength(1);
    expect(unbackedLookup({ text, called: new Set(["search_school_data"]), byName })).toEqual([]);
    expect(unbackedLookup({ text: "보드 1개입니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedLookup({ text, called: new Set(), byName: { has: () => false, get: () => null } })).toEqual([]);
  });
});

// #1482: 「댓글 2개 달아 줘」→ 되묻기 →「알아서 정해 주세요」 턴에서 도구 없이 "댓글을 달았습니다"라고 답했고 저장되지 않았다.
describe("쓰지 않고 한 것처럼 말한 답", () => {
  test("도구를 하나도 부르지 않고 저장을 마쳤다고 하면 되돌린다", () => {
    const text = "알아서 정해 진행했습니다. 첫 번째 글에 댓글을 달았습니다. 내용: 확인했습니다.";
    expect(doneWriteClaims(text)).toEqual(["첫 번째 글에 댓글을 달았습니다."]);
    const [one] = unbackedWrite({ text, called: new Set(), byName });
    expect(one.why).toContain("저장되지 않았");
    expect(one.why).toContain("개수");
  });

  test("도구를 불렀거나 앞 카드·남의 일·카드 대기를 말하는 문장은 넘어간다", () => {
    const text = "댓글을 달았습니다.";
    expect(unbackedWrite({ text, called: new Set(["manage_board"]), byName })).toEqual([]);
    expect(unbackedWrite({ text, called: new Set(["search_school_data"]), byName })).toEqual([]);
    expect(unbackedWrite({ text: "앞서 카드로 댓글을 달았습니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedWrite({ text: "이미 저장했습니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedWrite({ text: "김하늘 학생이 글을 올렸습니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedWrite({ text: "아직 저장하지 않았습니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedWrite({ text: "댓글 두 개를 달까요?", called: new Set(), byName })).toEqual([]);
  });
});
