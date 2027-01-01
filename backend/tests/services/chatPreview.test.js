import { lastMessagePreview, withoutQuote } from "../../src/services/chatPreview.js";
import { messagePreview, syncLastMessageWithEdit } from "../../src/services/boardChatMessageEdit.js";

const quote = `> 남구름[05:34] : ${"원문 ".repeat(30)}`;

describe("채팅 글의 한 줄 미리보기", () => {
  it("답장은 인용한 원문이 아니라 답장 글을 보인다", () => {
    expect(lastMessagePreview({ content: `${quote}\n\n세 시예요`, messageType: "text" })).toBe("세 시예요");
    expect(messagePreview({ content: `${quote}\n\n세 시예요`, messageType: "text" })).toBe("세 시예요");
    const room = { lastMessage: { content: "" } };
    syncLastMessageWithEdit(room, { _id: "m1", content: `${quote}\n\n네 시예요`, messageType: "text" }, "m1");
    expect(room.lastMessage.content).toBe("네 시예요");
  });

  it("보통 글·인용뿐인 글·빈 글은 그대로 둔다", () => {
    expect(withoutQuote("안녕\n> 뒤에 쓴 인용")).toBe("안녕\n> 뒤에 쓴 인용");
    expect(withoutQuote("> 혼잣말")).toBe("> 혼잣말");
    expect(withoutQuote(undefined)).toBe("");
    expect(lastMessagePreview({ content: "가".repeat(150) })).toHaveLength(100);
  });

  it("그림과 파일은 고정 글로 적는다", () => {
    expect(lastMessagePreview({ content: "", messageType: "image" })).toBe("[이미지]");
    expect(lastMessagePreview({ content: "", messageType: "file", attachment: { fileName: "안내.pdf" } })).toBe("[파일] 안내.pdf");
  });
});
