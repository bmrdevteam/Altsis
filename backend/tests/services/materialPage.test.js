/**
 * 자료 목록 쪽 나누기(#2386): 여러 출처를 합칠 때 아직 읽지 않은 자료를 건너뛰지 않고, 같은 날짜를 쪽 경계에서 가르지 않는다.
 */
import { mergeMaterialPage, pageLimit, takeSourcePage } from "../../src/services/materialPage.js";

const at = (day) => new Date(Date.UTC(2026, 11, day));
const item = (id, day) => ({ id, date: at(day) });

describe("pageLimit", () => {
  test("defaults to 30 and stays within 1..100", () => {
    expect(pageLimit(undefined)).toBe(30);
    expect(pageLimit("abc")).toBe(30);
    expect(pageLimit("0")).toBe(30);
    expect(pageLimit("-5")).toBe(1);
    expect(pageLimit("500")).toBe(100);
    expect(pageLimit("7")).toBe(7);
  });
});

describe("takeSourcePage", () => {
  const dateOf = (doc) => doc.date;

  test("a source read to its end has no frontier", () => {
    const docs = [item("a", 3), item("b", 2)];
    expect(takeSourcePage(docs, 2, dateOf)).toEqual({ docs, frontier: null });
    expect(takeSourcePage([], 2, dateOf)).toEqual({ docs: [], frontier: null });
  });

  test("a source with more keeps limit docs and reports the oldest kept date", () => {
    const { docs, frontier } = takeSourcePage([item("a", 3), item("b", 2), item("c", 1)], 2, dateOf);
    expect(docs.map((doc) => doc.id)).toEqual(["a", "b"]);
    expect(frontier).toEqual(at(2));
  });
});

describe("mergeMaterialPage", () => {
  test("sorts newest first and ends when every source is finished", () => {
    const page = mergeMaterialPage(
      [
        { items: [item("a", 5), item("c", 1)], frontier: null },
        { items: [item("b", 3)], frontier: null },
      ],
      10
    );
    expect(page.items.map((it) => it.id)).toEqual(["a", "b", "c"]);
    expect(page.nextBefore).toBeNull();
  });

  test("holds back items older than an unfinished source's frontier", () => {
    // 출처 1은 10일까지만 읽었고 더 있다(걸러져 1건만 남음). 출처 2의 5일 자료를 지금 내보내면 출처 1의 6~9일 자료를 건너뛴다.
    const page = mergeMaterialPage(
      [
        { items: [item("a", 12)], frontier: at(10) },
        { items: [item("b", 11), item("c", 5)], frontier: null },
      ],
      10
    );
    expect(page.items.map((it) => it.id)).toEqual(["a", "b"]);
    expect(page.nextBefore).toBe(at(10).toISOString());
  });

  test("still moves forward when a filtered source leaves nothing to show", () => {
    const page = mergeMaterialPage([{ items: [], frontier: at(10) }], 10);
    expect(page).toEqual({ items: [], nextBefore: at(10).toISOString() });
  });

  test("cuts at the limit but keeps items of the same date together", () => {
    const page = mergeMaterialPage(
      [{ items: [item("a", 9), item("b", 8), item("c", 8), item("d", 7)], frontier: null }],
      2
    );
    expect(page.items.map((it) => it.id)).toEqual(["a", "b", "c"]);
    expect(page.nextBefore).toBe(at(8).toISOString());
  });

  test("the last page of an exact fit has no next page", () => {
    const page = mergeMaterialPage([{ items: [item("a", 9), item("b", 8)], frontier: null }], 2);
    expect(page.nextBefore).toBeNull();
  });
});
