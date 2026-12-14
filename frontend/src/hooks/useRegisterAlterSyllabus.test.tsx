import { renderHook } from "@testing-library/react";
import useRegisterAlterSyllabus from "./useRegisterAlterSyllabus";

let registered: any = null;
jest.mock("contexts/alterContext", () => ({
  useAlter: () => ({
    registerPageContext: (ctx: any) => {
      registered = ctx;
      return () => {};
    },
  }),
}));

const formSyllabus = {
  data: [{ type: "table", data: { table: [[{ type: "input", id: "bg", name: "개설배경" }]] } }],
};

describe("#907 강의계획서 초안 반영", () => {
  test("수업 개설 칸은 info가 아니라 onApplyBasics로 넘긴다", () => {
    const onApplyInfo = jest.fn();
    const onApplyBasics = jest.fn(() => ({ applied: 2, skipped: 0 }));
    renderHook(() =>
      useRegisterAlterSyllabus({
        label: "수업 개설",
        subject: [],
        classTitle: "",
        getCurrentInfo: () => ({}),
        onApplyInfo,
        onApplyBasics,
        formSyllabus,
      })
    );
    const out = registered.applyInfoDraft({ 수업명: "AI 탐구", 수강정원: "20", 개설배경: "글" });
    expect(out).toEqual({ applied: 3, skipped: 0 });
    expect(onApplyInfo).toHaveBeenCalledWith({ bg: "글" });
    expect(onApplyBasics).toHaveBeenCalledWith({ 수업명: "AI 탐구", 수강정원: "20" });
  });

  test("넣을 곳이 없으면 수업 개설 칸은 건너뛴 것으로 센다", () => {
    renderHook(() =>
      useRegisterAlterSyllabus({
        label: "수업 개설",
        subject: [],
        classTitle: "",
        getCurrentInfo: () => ({}),
        onApplyInfo: jest.fn(),
        formSyllabus,
      })
    );
    expect(registered.applyInfoDraft({ 수업명: "AI 탐구" })).toEqual({ applied: 0, skipped: 1 });
  });
});
