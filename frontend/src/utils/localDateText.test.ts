import { localDateText, localDateTimeText } from "./localDateText";

test("UTC 시각을 이 기기의 시각으로 적는다(#2629)", () => {
  const iso = "2026-12-23T05:19:27.253Z";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  expect(localDateTimeText(iso)).toBe(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`);
  expect(localDateText("")).toBe("");
  expect(localDateTimeText("not a date")).toBe("");
});
