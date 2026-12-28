import {
  decideAction,
  isWriteOpen,
  readerRoom,
  sanitizeFields,
  sanitizeRecordData,
} from "../../src/services/altAppPolicy.js";
import {
  parseVisitorKey,
  publicSubjectFromHash,
  splitPublicToken,
} from "../../src/services/altAppToken.js";

describe("alt app policy", () => {
  const openForm = { isActive: true, settings: {} };
  const openApp = { status: "open", isActive: true };

  test("제출함 멤버는 자기 기록만 읽고 추가는 할 수 있다", () => {
    expect(decideAction({
      template: "submission",
      role: "respondent",
      action: "select",
      writeOpen: true,
      isStaff: false,
    })).toBe("own");
    expect(decideAction({
      template: "submission",
      role: "respondent",
      action: "insert",
      writeOpen: true,
      isStaff: false,
    })).toBe(true);
    expect(decideAction({
      template: "submission",
      role: "respondent",
      action: "delete",
      writeOpen: true,
      isStaff: false,
    })).toBe(false);
  });

  test("마감되면 멤버 쓰기는 거절되고 스태프 수정은 남는다", () => {
    expect(isWriteOpen(openForm, { status: "closed", isActive: true })).toBe(false);
    expect(decideAction({
      template: "shared",
      role: "respondent",
      action: "insert",
      writeOpen: false,
      isStaff: false,
    })).toBe(false);
    expect(decideAction({
      template: "shared",
      role: "admin",
      action: "update",
      writeOpen: false,
      isStaff: true,
    })).toBe(true);
  });

  test("외부 제출은 추가만, 외부 읽기는 전체 조회만 허용한다", () => {
    expect(decideAction({
      template: "submission",
      linkMode: "submit",
      action: "insert",
      writeOpen: true,
      isStaff: false,
    })).toBe(true);
    expect(decideAction({
      template: "submission",
      linkMode: "submit",
      action: "select",
      writeOpen: true,
      isStaff: false,
    })).toBe(false);
    expect(decideAction({
      template: "dashboard",
      linkMode: "read",
      action: "select",
      writeOpen: true,
      isStaff: false,
    })).toBe(true);
  });

  test("실시간 room은 조회 범위와 같고 클라이언트가 고르지 않는다", () => {
    expect(readerRoom({
      academyId: "a",
      appId: "app",
      userId: "user",
      select: "own",
      isStaff: false,
    })).toBe("altapp:a:app:own:user");
    expect(readerRoom({
      academyId: "a",
      appId: "app",
      userId: "staff",
      select: "own",
      isStaff: true,
    })).toBe("altapp:a:app:all");
  });

  test("선언되지 않은 필드는 기록에서 빠지고 필수값은 검사한다", () => {
    const fields = sanitizeFields([
      { key: "name", type: "string", required: true },
      { key: "photo", type: "file" },
    ]);
    expect(sanitizeRecordData(fields, { name: "민수", photo: "file-1", secret: "no" })).toEqual({
      name: "민수",
      photo: "file-1",
    });
    expect(() => sanitizeRecordData(fields, { photo: "file-1" })).toThrow("name");
  });

  test("공개 토큰은 아카데미와 64자 비밀로만 나뉜다", () => {
    expect(splitPublicToken(`academy.${"a".repeat(64)}`)?.academyId).toBe("academy");
    expect(splitPublicToken("academy.short")).toBeNull();
    expect(splitPublicToken("../other.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toBeNull();
  });

  test("공개 방문자는 링크마다·브라우저마다 다른 주체를 쓴다", () => {
    const hash = "a".repeat(64);
    const visitorA = "b".repeat(32);
    const visitorB = "c".repeat(32);
    expect(parseVisitorKey("short")).toBeNull();
    expect(publicSubjectFromHash(hash, visitorA)).not.toBe(
      publicSubjectFromHash(hash, visitorB)
    );
    // 기록에 남는 값이라 방문자 키를 그대로 담지 않는다.
    expect(publicSubjectFromHash(hash, visitorA)).not.toContain(visitorA);
    expect(publicSubjectFromHash(hash, visitorA)).toBe(publicSubjectFromHash(hash, visitorA));
  });
});
