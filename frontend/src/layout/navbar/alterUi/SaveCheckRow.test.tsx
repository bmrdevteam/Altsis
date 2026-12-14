import { renderToStaticMarkup } from "react-dom/server";
import SaveCheckRow from "./SaveCheckRow";
import { saveUnconfirmed } from "./confirmationCard";

const card = { id: "c1", stage: "before_execute", status: "consumed" };

describe("저장 확인 안 됨 줄(#879)", () => {
  test("다시 읽어 맞지 않았거나 읽지 못한 저장만 확인 안 됨이다", () => {
    expect(saveUnconfirmed("failed")).toBe(true);
    expect(saveUnconfirmed("error")).toBe(true);
    expect(saveUnconfirmed("ok")).toBe(false);
    expect(saveUnconfirmed("none")).toBe(false);
    expect(saveUnconfirmed(undefined)).toBe(false);
  });

  test("확인 안 됨이면 다시 확인과 되돌리기를 보인다", () => {
    const html = renderToStaticMarkup(<SaveCheckRow card={{ ...card, saveCheck: "failed" }} onUndo={() => {}} />);
    expect(html).toContain("확인 안 됨");
    expect(html).toContain("다시 확인");
    expect(html).toContain("되돌리기");
  });

  test("확인된 저장이나 확인 방법이 없는 저장에는 아무것도 보이지 않는다", () => {
    expect(renderToStaticMarkup(<SaveCheckRow card={{ ...card, saveCheck: "ok" }} onUndo={() => {}} />)).toBe("");
    expect(renderToStaticMarkup(<SaveCheckRow card={{ ...card, saveCheck: "none" }} onUndo={() => {}} />)).toBe("");
    expect(renderToStaticMarkup(<SaveCheckRow card={card} onUndo={() => {}} />)).toBe("");
  });
});
