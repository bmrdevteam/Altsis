/** 초안 고치기의 줄·칸 끼우기. 화면(frontend/src/utils/formDraftApply.test.ts)이 같은 경우를 본다. */
import fs from "fs";
import { applyFormOps } from "../../src/services/formDraftApply.js";

const cases = JSON.parse(fs.readFileSync(new URL("./__fixtures__/formTableInsert.cases.json", import.meta.url), "utf8"));

const cellOf = (span, id) => {
  const [rowSpan, colSpan] = span.split("x").map(Number);
  return { id, type: "paragraph", data: { text: id }, ...(rowSpan > 1 && { rowSpan }), ...(colSpan > 1 && { colSpan }) };
};
const spanText = ({ rowSpan, colSpan }) => (rowSpan || colSpan ? `${rowSpan ?? 1}x${colSpan ?? 1}` : "");

test.each(cases)("$name", ({ op, columns, spans, repeat, expect: want }) => {
  const table = spans.map((row, r) => row.map((span, c) => cellOf(span, `${r}-${c}`)));
  const current = { title: "양식", blocks: [{ id: "t", type: "table", data: { columns, table, ...(repeat && { dataRepeat: repeat }) } }] };
  const before = JSON.stringify(current);
  const { data } = applyFormOps(current, { ops: [{ ...op, blockId: "t" }] }).blocks[0];
  expect({ columns: data.columns, spans: data.table.map((row) => row.map(spanText)), repeat: data.dataRepeat }).toEqual({ repeat: undefined, ...want });
  expect(JSON.stringify(current)).toBe(before);
});
