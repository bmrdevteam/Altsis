import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import SheetAssessmentSection from "./SheetAssessmentSection";
import { gradeDraftFromAssessment } from "./sheetUnsavedWork";

const form: any = { fields: [{ _id: "q1", gradingMethod: "rubric", rubricId: "r1" }], rubrics: [{ id: "r1", levels: [{ id: "a", points: 6 }, { id: "b", points: 2 }] }] };
const row: any = { _id: "row", data: { _assessment: { byField: { q1: { byRubric: { r1: { max: 6 } } } }, final: { status: "draft", score: 0, max: 6 } } } };

const Screen = ({ onSave }: { onSave: () => void }) => {
  const [draft, setDraft] = useState(gradeDraftFromAssessment(row.data._assessment));
  return (
    <>
      <button onClick={() => setDraft((p) => ({ ...p, byField: { q1: { byRubric: { r1: { levelId: "b" } } } } }))}>수준 고르기</button>
      <SheetAssessmentSection form={form} row={row} canManage gradeDraft={draft} setGradeDraft={setDraft} isSavingGrade={false} onSave={onSave} />
    </>
  );
};

test("수준을 고르면 저장하기 전에도 총점이 바뀌고, 저장·확정은 총점보다 먼저 온다", () => {
  const onSave = jest.fn();
  render(<Screen onSave={onSave} />);
  expect(screen.getByText("0 / 6점")).toBeInTheDocument();
  fireEvent.click(screen.getByText("수준 고르기"));
  const total = screen.getByText("2 / 6점");
  const finalize = screen.getByRole("button", { name: "평가 확정" });
  expect(finalize.compareDocumentPosition(total) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(finalize);
  expect(onSave).toHaveBeenCalledWith({ finalize: true });
});
