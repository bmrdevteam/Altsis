import { userTurnContent } from "../../core/turnImages.js";
import { toFenceTranscript } from "../fence.js";

test("fence 대화로 바꿔도 첨부 사진 parts가 남는다 (#731)", () => {
  const [user] = toFenceTranscript([{ role: "user", content: userTurnContent("봐 줘", [{ data: "AAAA", name: "a.png" }]) }]);
  expect(user.content[1]).toEqual({ type: "image", mimeType: "image/jpeg", data: "AAAA" });
});
