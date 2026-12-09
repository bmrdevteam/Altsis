import { connectionDetail, googleReturnMessage } from "./connectionSettingsModel";

describe("googleReturnMessage", () => {
  it("돌아온 값이 없으면 아무것도 보이지 않는다", () => {
    expect(googleReturnMessage(null)).toBeNull();
    expect(googleReturnMessage("")).toBeNull();
  });

  it("연결과 실패 이유를 나눠 보인다", () => {
    expect(googleReturnMessage("connected")?.kind).toBe("notice");
    expect(googleReturnMessage("scope")?.text).toContain("일정 권한");
    expect(googleReturnMessage("state")?.kind).toBe("error");
    expect(googleReturnMessage("<script>")?.text).toBe(
      "구글 캘린더를 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    );
  });
});

describe("connectionDetail", () => {
  it("있는 값만 잇는다", () => {
    expect(connectionDetail({ accountEmail: "a@example.test" })).toBe("계정 a@example.test");
    expect(connectionDetail({})).toBe("");
  });
});
