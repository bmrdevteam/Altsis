import { connectionDetail, driveFileKind, googleReturnMessage } from "./connectionSettingsModel";

describe("googleReturnMessage", () => {
  it("돌아온 값이 없으면 아무것도 보이지 않는다", () => {
    expect(googleReturnMessage(null)).toBeNull();
    expect(googleReturnMessage("")).toBeNull();
  });

  it("연결과 실패 이유를 나눠 보인다", () => {
    expect(googleReturnMessage("connected")?.kind).toBe("notice");
    expect(googleReturnMessage("scope")?.text).toContain("일정 권한");
    expect(googleReturnMessage("state")?.kind).toBe("error");
    expect(googleReturnMessage("<script>", "calendar")?.text).toBe(
      "구글 캘린더를 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    );
    // 어느 서비스인지 모르면 서비스 이름을 붙이지 않는다.
    expect(googleReturnMessage("failed")?.text).toBe("구글 계정을 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  });

  it("드라이브에서 돌아오면 드라이브 문구를 쓴다", () => {
    expect(googleReturnMessage("connected", "drive")?.text).toContain("파일 고르기");
    expect(googleReturnMessage("scope", "drive")?.text).toContain("드라이브 권한");
    expect(googleReturnMessage("failed", "drive")?.text).toContain("구글 드라이브를");
  });
});

describe("driveFileKind", () => {
  it("구글 형식과 텍스트를 이름으로 바꾼다", () => {
    expect(driveFileKind("application/vnd.google-apps.spreadsheet")).toBe("구글 시트");
    expect(driveFileKind("text/markdown")).toBe("텍스트");
    expect(driveFileKind("image/png")).toBe("기타");
  });
});

describe("connectionDetail", () => {
  it("있는 값만 잇는다", () => {
    expect(connectionDetail({ accountEmail: "a@example.test" })).toBe("계정 a@example.test");
    expect(connectionDetail({})).toBe("");
  });
});
