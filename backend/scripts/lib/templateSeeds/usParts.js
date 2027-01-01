/** What the U.S. report cards and the transcript share: the header with the school name, the student line and the signature lines. */
import { data, issuePath, text } from "./blocks.js";

export const NAVY = "#26304f";
const bare = { borderStyle: "none", borderWidth: 0 };

/** School name and title on the left, one fact on the right, a navy rule below */
export const usHeader = ({ table, rule }, { title, note, right }) => [
  table({
    columns: [3, 1],
    rows: [
      [data(issuePath("school"), { ...bare, fontSize: "15px", fontWeight: 700 }), text(right.name, { ...bare, align: "right", fontSize: "13px" })],
      [text(title, { ...bare, fontSize: "27px", fontWeight: 700 }), data(right.location, { ...bare, align: "right", fontSize: "17px", fontWeight: 700 })],
      ...(note ? [[text(note, { ...bare, fontSize: "12px" }), text("", bare)]] : []),
    ],
    ...bare,
  }),
  rule({ thickness: 3, color: NAVY }),
];

/** Small names over bold values, without lines. facts: [name, location, width] */
export const factLine = ({ table }, facts) =>
  table({
    columns: facts.map(([, , width = 1]) => width),
    rows: [facts.map(([name]) => text(name, { ...bare, fontSize: "12px" })), facts.map(([, location]) => data(location, { ...bare, fontSize: "16px", fontWeight: 700 }))],
    ...bare,
    rowHeight: 20,
  });

/** Lines to sign on, side by side */
export const signLines = ({ paragraph, rule }, names) => {
  const width = 100 / names.length;
  return [paragraph("", { fontSize: "20px" }), ...names.map(() => rule({ width, color: "#444444" })), ...names.map((name) => paragraph(name, { width, fontSize: "13px" }))];
};
