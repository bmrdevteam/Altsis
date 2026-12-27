import { renderHook } from "@testing-library/react";
import { announceExternalEdit } from "components/markdown/extensions/externalEditReview";
import useRegisterAlterDocument from "./useRegisterAlterDocument";

let registered: any = null;
jest.mock("contexts/alterContext", () => ({
  useAlter: () => ({
    registerPageContext: (ctx: any) => {
      registered = ctx;
      return () => {};
    },
  }),
}));
jest.mock("components/markdown/extensions/externalEditReview", () => ({
  announceExternalEdit: jest.fn(),
}));
jest.mock("components/markdown/extensions/selectionShare", () => ({
  getSharedSelectionText: () => "",
}));

/** 편집 화면 대신 제목과 본문을 쥔 상자 */
const openScreen = () => {
  const doc = { title: "우리 동네 물길 지도", content: "앞 글" };
  renderHook(() =>
    useRegisterAlterDocument({
      getDocument: () => doc,
      setTitle: (title) => {
        doc.title = title;
      },
      setContent: (content) => {
        doc.content = content;
      },
    })
  );
  return doc;
};
/** 편집기가 「되돌리기」 뒤에 부르는 것 */
const reverted = () => (announceExternalEdit as jest.Mock).mock.calls.slice(-1)[0][1]();

// 제목이 새 제목으로 남으면 다시 부탁할 때 Alter가 다 고친 문서로 읽었다(2026-12-27).
describe("Alter 초안을 되돌릴 때의 제목", () => {
  test("함께 바뀐 제목도 돌아온다", () => {
    const doc = openScreen();
    registered.applyDocumentDraft({ title: "환경 생태 수업", content: "새 글" });
    expect(doc.title).toBe("환경 생태 수업");
    reverted();
    expect(doc.title).toBe("우리 동네 물길 지도");
  });

  test("그사이 사용자가 고친 제목은 그대로 둔다", () => {
    const doc = openScreen();
    registered.applyDocumentDraft({ title: "환경 생태 수업", content: "새 글" });
    doc.title = "내가 고친 제목";
    reverted();
    expect(doc.title).toBe("내가 고친 제목");
  });

  test("초안에 제목이 없으면 제목을 건드리지 않는다", () => {
    const doc = openScreen();
    registered.applyDocumentDraft({ title: "", content: "새 글" });
    doc.title = "";
    reverted();
    expect(doc.title).toBe("");
  });
});
