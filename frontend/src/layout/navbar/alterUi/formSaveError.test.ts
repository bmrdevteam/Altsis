import { formSaveErrorText } from "./formSaveError";

describe("양식 저장 실패 말", () => {
  it("같은 제목(409)이면 까닭과 다음 할 일을 한국어로", () => {
    const text = formSaveErrorText({ response: { status: 409 }, message: "Request failed with status code 409" }, "[Muse 시험] 방과후 신청 확인서 1933");
    expect(text).toContain("같은 제목의 양식 「[Muse 시험] 방과후 신청 확인서 1933」이 이미 있어");
    expect(text).not.toContain("status code");
  });

  it("영문 기술 오류는 보이지 않는다", () => {
    expect(formSaveErrorText({ message: "Request failed with status code 500", response: { status: 500 } }, "x")).toBe(
      "양식을 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요."
    );
  });
});
