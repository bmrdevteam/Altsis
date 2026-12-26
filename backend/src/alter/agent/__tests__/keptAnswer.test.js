import { createFinalChecks } from "../finalChecks.js";

const BODY =
  "토론에서 상대의 근거를 먼저 요약한 뒤 반박하며 논리적으로 말함. 시의 화자를 할머니 댁에서 지낸 경험과 연결하여 발표하고 작품을 자신의 삶에 비추어 이해함. 고쳐쓰기에서 문장 호응을 스스로 세 번 점검하고 고쳐 글의 완성도를 높임.";
const DRAFT = `${BODY}\n\n관찰 메모에 있던 내용만 넣었습니다.`;
const turn = (called = []) => ({ called: new Set(called), read: new Set(), byName: new Map(), unread: () => [], userMessage: "관찰 메모야. 이걸로 세특 문장 바로 써 줘." });

describe("저장 이야기로 되돌린 답이 본문을 잃으면 처음 답을 쓴다", () => {
  const redo = () => {
    const checks = createFinalChecks();
    expect(checks.next(DRAFT, turn())?.id).toBe("read");
    return checks;
  };
  it("본문 없이 저장 이야기만 남긴 답은 버린다", () => {
    expect(redo().settle("아직 저장된 것은 없습니다. 위 문장은 이 대화창에만 적은 초안입니다.", turn())).toBe(DRAFT);
  });
  it("본문을 지킨 답은 고친 쪽을 쓴다", () => {
    const fixed = `${BODY}\n\n메모에 있던 내용으로만 썼습니다.`;
    expect(redo().settle(fixed, turn())).toBe(fixed);
  });
  it("도구를 불러 카드를 낸 답은 건드리지 않는다", () => {
    expect(redo().settle("카드를 만들었습니다.", turn(["write_post"]))).toBe("카드를 만들었습니다.");
  });
});
