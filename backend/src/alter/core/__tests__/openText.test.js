import { openTextNote } from "../openText.js";

const long = [{ role: "user", content: "실험 안내로 정리해 줘" }, { role: "assistant", content: "안내 글 ".repeat(80) }];
const turn = { message: "응급실 번호도 넣어 줘. 번호는 몰라", history: long, revises: true, openWork: false };

test("답에 바로 쓴 글을 고칠 때만 글 전체를 다시 쓰게 한다", () => {
  expect(openTextNote(turn)).toContain("글 전체");
  expect(openTextNote({ ...turn, revises: false })).toBe("");
  expect(openTextNote({ ...turn, openWork: true })).toBe("");
  expect(openTextNote({ ...turn, message: "이걸로 활동지 만들어 줘. 답은 빼고" })).toBe("");
  expect(openTextNote({ ...turn, history: [{ role: "assistant", content: "네." }] })).toBe("");
  expect(openTextNote({ ...turn, history: [...long, { role: "user", content: "순서 바로잡아 줘" }, { role: "assistant", content: "순서를 바로잡았습니다." }] })).toContain("글 전체");
});
