/**
 * 생각 과정 저장(2026-12-18): 답을 만드는 동안 보인 단계 줄을 답 메시지에 남겨,
 * 대화를 다시 열거나 새로고침해도 "생각 과정 n단계"가 그대로 보이게 한다.
 */
const mockCreateMessage = jest.fn();

jest.mock("../../src/models/AlterConversation.js", () => ({
  AlterConversation: () => ({
    create: async (doc) => ({ ...doc, _id: "c1", save: async () => {}, toObject() { return { ...this }; } }),
    updateMany: async () => ({}),
  }),
}));

jest.mock("../../src/models/AlterMessage.js", () => ({
  AlterMessage: () => ({
    create: async (doc) => {
      mockCreateMessage(doc);
      return { toObject: () => doc };
    },
  }),
}));

jest.mock("../../src/models/index.js", () => ({
  Season: () => ({
    findById: () => ({ select: () => ({ lean: async () => ({ school: "507f1f77bcf86cd799439099", year: "2026학년도", term: "2학기" }) }) }),
  }),
}));

jest.mock("../../src/_s3/fileBucket.js", () => ({
  signUrlForView: () => "",
}));

import { appendAlterTurn } from "../../src/services/alterConversations.js";
import { thinkingField } from "../../src/alter/core/thinkingSteps.js";

const SEASON = "507f1f77bcf86cd799439011";

test("답 메시지에 생각 과정 줄을 정리해 저장한다", async () => {
  await appendAlterTurn({
    academyId: "a1",
    userId: "u1",
    seasonId: SEASON,
    userMessage: "명단 보여 줘",
    assistantMessage: "확인했습니다.",
    thinking: ["설정 확인 중...", "설정 확인 중...", "  ", "학생 명단: 12명"],
  });
  const [userDoc, assistantDoc] = mockCreateMessage.mock.calls.map(([doc]) => doc);
  expect(userDoc.role).toBe("user");
  expect(userDoc.thinking).toBeUndefined();
  expect(assistantDoc.role).toBe("assistant");
  expect(assistantDoc.thinking).toEqual(["설정 확인 중...", "학생 명단: 12명"]);
});

test("생각 과정 줄이 없으면 필드를 만들지 않는다(예전 메시지와 같은 모양)", () => {
  expect(thinkingField(undefined)).toEqual({});
  expect(thinkingField([" ", ""])).toEqual({});
  expect(thinkingField(["a"])).toEqual({ thinking: ["a"] });
});
