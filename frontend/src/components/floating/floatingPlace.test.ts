import { floatingPlace } from "./floatingPlace";

describe("펼친 목록 자리(floatingPlace)", () => {
  const view = { width: 1440, height: 900 };
  test("자리가 있으면 칸 바로 아래, 칸 너비", () => {
    expect(floatingPlace({ top: 100, bottom: 130, left: 200, width: 300 }, 160, view)).toEqual({
      top: 134, left: 200, width: 300, maxHeight: 900 - 130 - 4 - 8, up: false,
    });
  });
  test("아래가 모자라고 위가 넓으면 위로 편다", () => {
    const at = floatingPlace({ top: 800, bottom: 830, left: 200, width: 300 }, 300, view);
    expect(at.up).toBe(true);
    expect(at.top).toBe(800 - 4 - 300);
  });
  test("가장 작은 너비를 지키고 화면 오른쪽 밖으로 나가지 않는다", () => {
    const at = floatingPlace({ top: 100, bottom: 130, left: 1300, width: 100 }, 100, view, { minWidth: 320 });
    expect(at.width).toBe(320);
    expect(at.left).toBe(1440 - 8 - 320);
  });
  test("메뉴는 아래도 위도 모자라면 누른 칸을 덮고 화면 안에 다 보인다", () => {
    const low = { width: 1440, height: 813 };
    const row = { top: 360, bottom: 396, left: 1200, width: 36 };
    expect(floatingPlace(row, 480, low).maxHeight).toBeLessThan(480);
    expect(floatingPlace(row, 480, low, { overlap: true })).toMatchObject({ top: 813 - 8 - 480, maxHeight: 813 - 16 });
    expect(floatingPlace(row, 2000, low, { overlap: true })).toMatchObject({ top: 8, maxHeight: 813 - 16 });
    // 한쪽이라도 들어가면 그쪽에 편다
    expect(floatingPlace(row, 300, low, { overlap: true })).toEqual(floatingPlace(row, 300, low));
  });
  test("높이 상한을 넘지 않는다", () => {
    expect(floatingPlace({ top: 100, bottom: 130, left: 0, width: 200 }, 600, view, { maxHeight: 165 }).maxHeight).toBe(165);
  });
});
