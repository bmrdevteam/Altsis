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
    expect(onApplyBasics).toHaveBeenCalledWith({ 수업명: "AI 탐구", 수강정원: "20" }, undefined);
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

  test("새 수업 초안의 시간 칸을 함께 넘기고, 양식에 같은 이름의 칸이 있으면 그 칸에 넣는다", () => {
    const onApplyInfo = jest.fn();
    const onApplyBasics = jest.fn(() => ({ applied: 1, skipped: 0 }));
    const withRoom = { data: [{ type: "table", data: { table: [[{ type: "input", id: "room", name: "강의실" }]] } }] };
    renderHook(() =>
      useRegisterAlterSyllabus({ label: "수업 개설", subject: [], classTitle: "", getCurrentInfo: () => ({}), getNewCourse: () => ({ 수강정원: "15" }), onApplyInfo, onApplyBasics, formSyllabus: withRoom })
    );
    const time = [{ label: "월4", day: "월", start: "12:00", end: "12:50" }];
    registered.applyInfoDraft({ 시간: "월 4교시", 강의실: "과학실" }, time);
    expect(onApplyBasics).toHaveBeenCalledWith({ 시간: "월 4교시" }, time);
    expect(onApplyInfo).toHaveBeenCalledWith({ room: "과학실" });
    expect(registered.getNewCourse()).toEqual({ 수강정원: "15" });
  });
});
