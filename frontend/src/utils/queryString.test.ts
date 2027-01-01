import { queryString } from "utils/queryString";

it("값이 없는 조건은 주소에 붙이지 않는다", () => {
  expect(queryString({ q: undefined, sid: "s1", seasonId: undefined })).toBe("?sid=s1&");
});

it("빈 글·거짓·0은 값이라 그대로 보내고, 글자는 주소에 맞게 바꾼다", () => {
  expect(queryString({ q: "", checked: false, skip: 0, name: "가 나&다" })).toBe(
    `?q=&checked=false&skip=0&name=${encodeURIComponent("가 나&다")}&`
  );
});

it("조건이 없으면 붙이는 것이 없다", () => {
  expect(queryString()).toBe("");
});
