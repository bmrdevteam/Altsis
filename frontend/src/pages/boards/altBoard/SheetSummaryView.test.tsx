import { renderToStaticMarkup } from "react-dom/server";
import { TAltForm } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import SheetSummaryView from "./SheetSummaryView";

const fields = [{ _id: "n", label: "권수", type: "number" }] as TAltForm["fields"];
const form = { _id: "f", title: "독서", fields, rubrics: [], settings: {} } as unknown as TAltForm;
const rows = [1, 2, 3].map((n) => ({ _id: String(n), data: { n } })) as unknown as TAltSheetRow[];
// jsdom은 var()로 준 색을 버리므로 글자로 그려 본다
const draw = (shown: TAltSheetRow[]) => renderToStaticMarkup(<SheetSummaryView form={form} rows={shown} allRows={rows} visibleFields={fields} canManage={false} />);
const colorOf = (html: string, label: string) => new RegExp(`background:(var\\(--sheet-chart-\\d\\))" aria-hidden="true"></span><span[^>]*title="${label}"`).exec(html)?.[1];

test("찾아서 거르면 전체와 거른 수를 함께 적고, 항목의 색은 그대로다", () => {
  const all = draw(rows);
  const found = draw([rows[2]]);
  expect(all).toContain("전체 응답 3개<");
  expect(found).toContain("전체 응답 3개 중 1개");
  expect(colorOf(all, "3")).toBe("var(--sheet-chart-3)");
  expect(colorOf(found, "3")).toBe("var(--sheet-chart-3)");
});
