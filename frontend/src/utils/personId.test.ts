import { nameWithLoginId, shownLoginId } from "./personId";

const OID = "65a000000000000000000001";

test("아이디가 있으면 이름 뒤에 붙는다", () => {
  expect(nameWithLoginId({ user: OID, userId: "kim", userName: "김교사" })).toBe("김교사(kim)");
  expect(nameWithLoginId({ _id: OID, userId: "kim", userName: "김교사" }, " ")).toBe("김교사 (kim)");
});

test("아이디 자리에 번호가 온 사람은 이름만 보인다", () => {
  expect(nameWithLoginId({ user: OID, userId: OID, userName: "김교사" })).toBe("김교사");
  expect(shownLoginId({ _id: OID, userId: OID })).toBe("");
});
