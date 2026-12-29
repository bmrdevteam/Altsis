/** 주관식의 정답 칸과 교사의 직접 채점 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import QuizFieldSettings from "./QuizFieldSettings";
import QuizSettingsPanel from "./QuizSettingsPanel";
import useQuizGrading from "./useQuizGrading";

const mockApi = { RQuizExamAttempts: jest.fn(), UQuizRowScores: jest.fn() };
jest.mock("hooks/useQuizExamAPI", () => ({ __esModule: true, default: () => mockApi }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn() }));

const essay: any = { _id: "why", label: "까닭", type: "textarea", permission: "respondent", points: 20 };
const choice: any = { _id: "leaf", label: "기공", type: "radio", permission: "respondent", points: 10, correctAnswer: "기공" };
const form: any = {
  _id: "f1",
  fields: [choice, essay],
  settings: { quizMode: true, quizSettings: { scoreReveal: "afterGrading", answerReveal: "never", showWrongMarks: true, exam: { enabled: true, minutes: 40 } } },
};
const row: any = { _id: "r1", _respondentId: "sample07", data: { leaf: "기공", why: "빛", _quiz_score: 10, _quiz_total: 30, _quiz_pending: 1, _quiz_fieldScores: { leaf: 10 } } };

const Doc = ({ onSaved, canGrade = true }: { onSaved: (row: any) => void; canGrade?: boolean }) => {
  const grading = useQuizGrading({ form, row, canGrade, onSaved });
  return (
    <>
      {grading.header}
      {form.fields.map((field: any) => (
        <div key={field._id}>{grading.fieldScore(field)}</div>
      ))}
      <output>{String(grading.dirty)}</output>
    </>
  );
};

beforeEach(() => {
  mockApi.RQuizExamAttempts.mockReset().mockResolvedValue({
    now: "2026-12-28T02:00:00.000Z",
    attempts: [{ userId: "sample07", userName: "배지호", leaves: [{ at: "2026-12-28T01:14:00.000Z", seconds: 72 }], extraMinutes: 0, endsAt: null }],
  });
  mockApi.UQuizRowScores.mockReset().mockResolvedValue({ row: { ...row, data: { ...row.data, _quiz_manual: { why: 15 } } } });
});

test("교사는 직접 채점할 문항에 점수를 적어 저장하고, 배점을 넘긴 점수는 보내지 않는다", async () => {
  const onSaved = jest.fn();
  render(<Doc onSaved={onSaved} />);
  await act(async () => { await Promise.resolve(); });
  expect(screen.getByText("점수: 10 / 30점")).toBeTruthy();
  expect(screen.getByText("채점할 문항 1개")).toBeTruthy();
  expect(screen.getByText("10 / 10")).toBeTruthy();
  expect(screen.getByText("화면 벗어남 1번")).toBeTruthy();
  expect(screen.getByText(/1분 12초/)).toBeTruthy();

  const box = screen.getByRole("spinbutton");
  fireEvent.change(box, { target: { value: "25" } });
  await act(async () => { fireEvent.click(screen.getByText("저장")); });
  expect(mockApi.UQuizRowScores).not.toHaveBeenCalled();

  fireEvent.change(box, { target: { value: "15" } });
  expect(screen.getByRole("status").textContent).toBe("true");
  await act(async () => { fireEvent.click(screen.getByText("저장")); });
  expect(mockApi.UQuizRowScores).toHaveBeenCalledWith({ params: { form: "f1", row: "r1" }, data: { scores: { why: 15 } } });
  expect(onSaved).toHaveBeenCalled();
});

test("채점할 수 없는 사람에게는 점수 칸도 벗어난 기록도 없다", async () => {
  render(<Doc onSaved={jest.fn()} canGrade={false} />);
  await act(async () => { await Promise.resolve(); });
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(mockApi.RQuizExamAttempts).not.toHaveBeenCalled();
});

test("주관식 정답은 여러 개 적고 지울 수 있다", () => {
  const Edit = () => {
    const [field, setField] = useState<any>({ ...essay });
    return (
      <>
        <QuizFieldSettings field={field} onChange={(patch) => setField((now: any) => ({ ...now, ...patch }))} />
        <output>{JSON.stringify(field.correctAnswer ?? null)}</output>
      </>
    );
  };
  render(<Edit />);
  const answers = () => JSON.parse(screen.getByRole("status").textContent!);
  fireEvent.click(screen.getByRole("button", { name: "정답으로 채점" }));
  for (const word of ["광합성", "광합성 작용"]) {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: word } });
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
  }
  expect(answers()).toEqual(["광합성", "광합성 작용"]);
  fireEvent.click(screen.getByRole("button", { name: "광합성 지우기" }));
  expect(answers()).toEqual(["광합성 작용"]);
  fireEvent.click(screen.getByRole("button", { name: "직접 채점" }));
  expect(answers()).toBeNull();
});

test("시험을 켜면 시간 제한과 막을 것을 고를 수 있다", () => {
  const onChange = jest.fn();
  const value: any = { scoreReveal: "immediately", answerReveal: "never", showWrongMarks: true };
  const { rerender } = render(<QuizSettingsPanel value={value} onChange={onChange} />);
  expect(screen.queryByText("시간 제한")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox", { name: "시험" }));
  const next = onChange.mock.calls[0][0];
  expect(next.exam).toMatchObject({ enabled: true, minutes: 40, blockCopy: true, alterOff: true });
  rerender(<QuizSettingsPanel value={next} onChange={onChange} />);
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "" } });
  expect(onChange.mock.calls[1][0].exam.minutes).toBe(0);
});
