import { renderHook } from "@testing-library/react";
import useRegisterAlterSyllabusView from "./useRegisterAlterSyllabusView";

const mockRegister = jest.fn((_ctx: any) => () => {});
jest.mock("contexts/alterContext", () => ({
  useAlter: () => ({ registerPageContext: mockRegister }),
}));
jest.mock("utils/alterChatSnapshot", () => ({
  buildSyllabusViewChatSnapshot: (course: any) => ({ title: course.classTitle, info: course.info }),
}));

describe("#2478 강의계획서 보기 문맥 등록", () => {
  beforeEach(() => mockRegister.mockClear());

  test("그릴 때마다 새 수업 객체를 넘겨도 다시 등록하지 않고, 스냅샷은 최신 객체를 읽는다", () => {
    const { rerender } = renderHook(({ info }) => useRegisterAlterSyllabusView({ course: { _id: "c1", classTitle: "과학", subject: ["과학"], info } }), {
      initialProps: { info: "처음" },
    });
    rerender({ info: "처음" });
    rerender({ info: "바뀐 내용" });
    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(mockRegister.mock.calls[0][0].getChatSnapshot()).toEqual({ title: "과학", info: "바뀐 내용" });
  });

  test("다른 수업이 되면 다시 등록한다", () => {
    const { rerender } = renderHook(({ id }) => useRegisterAlterSyllabusView({ course: { _id: id, classTitle: "과학" } }), {
      initialProps: { id: "c1" },
    });
    rerender({ id: "c2" });
    expect(mockRegister).toHaveBeenCalledTimes(2);
  });
});
