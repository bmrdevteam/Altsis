import {
  GOOGLE_RETURN_TTL_MS,
  connectionDetail,
  driveFileKind,
  googleReturnMessage,
  takeGoogleReturn,
} from "./connectionSettingsModel";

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

describe("takeGoogleReturn", () => {
  const memoryStore = () => {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    };
  };
  const t0 = 1_800_000_000_000;

  it("주소에서 값을 지운 뒤 다시 그려진 화면에도 같은 문구를 준다", () => {
    const store = memoryStore();
    const first = takeGoogleReturn("connected", "drive", t0, store);
    expect(first?.text).toContain("구글 드라이브를 연결했습니다.");
    // 두 번째 화면: 주소에는 이미 값이 없다.
    expect(takeGoogleReturn(null, null, t0 + 300, store)).toEqual(first);
  });

  it("시간이 지나면 더 보이지 않고 보관한 값도 지운다", () => {
    const store = memoryStore();
    takeGoogleReturn("denied", "calendar", t0, store);
    expect(takeGoogleReturn(null, null, t0 + GOOGLE_RETURN_TTL_MS + 1, store)).toBeNull();
    expect(store.data.size).toBe(0);
    expect(takeGoogleReturn(null, null, t0 + 1, store)).toBeNull();
  });

  it("새로 돌아온 결과가 보관해 둔 것보다 먼저다", () => {
    const store = memoryStore();
    takeGoogleReturn("connected", "calendar", t0, store);
    expect(takeGoogleReturn("scope", "drive", t0 + 100, store)?.text).toContain("드라이브 권한");
    expect(takeGoogleReturn(null, null, t0 + 200, store)?.text).toContain("드라이브 권한");
  });

  it("보관하는 것은 주소의 값뿐이고 문구는 다시 만든다", () => {
    const store = memoryStore();
    takeGoogleReturn("connected", "calendar", t0, store);
    expect([...store.data.values()].join("")).not.toContain("연결했습니다");
    // 손댄 값이 들어 있어도 정해진 문구만 나온다.
    store.data.set(
      "alter:googleReturn",
      JSON.stringify({ value: "<img src=x>", service: "drive", text: "엉뚱한 문구", at: t0 }),
    );
    expect(takeGoogleReturn(null, null, t0 + 1, store)?.text).toBe(
      "구글 드라이브를 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    );
  });

  it("저장소가 없거나 깨져 있어도 주소로 온 문구는 보여 준다", () => {
    expect(takeGoogleReturn("connected", "calendar", t0, null)?.kind).toBe("notice");
    expect(takeGoogleReturn(null, null, t0, null)).toBeNull();
    const broken = {
      getItem: () => "{not json",
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => undefined,
    };
    expect(takeGoogleReturn("connected", "calendar", t0, broken)?.kind).toBe("notice");
    expect(takeGoogleReturn(null, null, t0, broken)).toBeNull();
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
