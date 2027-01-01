import { TBoard } from "types/board";
import { getBoardSeasonLabel, withSyllabusMeta } from "./boardLabels";

const board = { _id: "b1", name: "보드", syllabus: "s1", scope: "school" } as unknown as TBoard;
const syllabus = { _id: "s1", classTitle: "수학", year: "2026학년도", term: "2학기" };

test("수업 화면에서 연 보드도 목록처럼 그 수업의 학기를 알린다", () => {
  expect(getBoardSeasonLabel(board)).toBeNull();
  expect(getBoardSeasonLabel(withSyllabusMeta(board, syllabus))).toBe("2026학년도 2학기");
});

test("서버가 붙인 수업 정보가 있거나 수업을 아직 읽지 못했으면 그대로 둔다", () => {
  const listed = { ...board, syllabusMeta: { _id: "s1", classTitle: "수학", coursePath: "/courses/mentoring/s1" } } as TBoard;
  expect(withSyllabusMeta(listed, syllabus)).toBe(listed);
  expect(withSyllabusMeta(board, undefined)).toBe(board);
});
