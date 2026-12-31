import { directRoomStub, findDirectRoom, roomDraftKey } from "./directRoom";

const me = { user: "me", userId: "me01", userName: "나" };
const partner = { user: "a", userId: "a01", userName: "김별" };

describe("directRoom", () => {
  it("상대로 방을 찾는다", () => {
    const made = { ...directRoomStub(me, partner), _id: "r1" };
    const group = { ...made, _id: "r2", type: "group" as const };
    expect(findDirectRoom([group, made], "a", "me")?._id).toBe("r1");
    expect(findDirectRoom([group, made], "b", "me")).toBeUndefined();
  });

  it("쓰던 글의 이름표는 방이 생겨도 같다", () => {
    const stub = directRoomStub(me, partner);
    expect(stub._id).toBe("");
    expect(roomDraftKey(stub, "me")).toBe("direct:a");
    expect(roomDraftKey({ ...stub, _id: "r1" }, "me")).toBe("direct:a");
    expect(roomDraftKey({ ...stub, _id: "r2", type: "group" }, "me")).toBe("r2");
    expect(roomDraftKey(null, "me")).toBe("");
  });
});
