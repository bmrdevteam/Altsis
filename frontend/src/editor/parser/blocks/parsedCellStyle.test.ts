/** 인쇄: 브라우저가 빼는 바탕색을, 양식이 스스로 정한 칸만 찍는다 */
import { parsedCellStyle, parsedTableStyle } from "./parsedCellStyle";

test("바탕을 정한 칸과 그림을 깐 칸은 바탕까지 찍는다", () => {
  expect(parsedCellStyle({ backgroundColor: "#cfe0f5" })).toMatchObject({ backgroundColor: "#cfe0f5", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" });
  expect(parsedCellStyle({ backgroundImage: "a.png" })).toMatchObject({ backgroundImage: "url(a.png)", backgroundSize: "cover", backgroundPosition: "center", printColorAdjust: "exact" });
  expect(parsedTableStyle({ backgroundColor: "#ffffff" }).printColorAdjust).toBe("exact");
});

test("바탕을 정하지 않은 칸은 표가 정했어도 화면의 회색을 찍지 않는다", () => {
  for (const cell of [undefined, {}, { borderColor: "#111111", borderStyle: "solid", borderWidth: 1 }]) expect(parsedCellStyle(cell).printColorAdjust).toBe("economy");
});

test("글꼴과 줄을 그대로 옮긴다", () => {
  const look = { fontFamily: "Noto Serif KR", fontSize: "12px", fontWeight: 600, borderWidth: 1, borderColor: "#8c8c8c", borderStyle: "solid" };
  expect(parsedCellStyle(look)).toMatchObject(look);
  expect(parsedTableStyle(look)).toMatchObject(look);
});
