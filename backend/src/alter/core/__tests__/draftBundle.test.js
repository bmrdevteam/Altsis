import { earlierDocs, mapDocs, withEarlier } from "../draftBundle.js";
import { priorDocFromHistory } from "../draftEdit.js";

const doc = (title, content = `${title} 본문`) => ({ kind: "document", docType: "general", title, content });

test("한 턴에 만든 앞 문서를 버리지 않고 마지막 문서에 담는다", () => {
  const all = [doc("가정통신문"), doc("회신서"), doc("안건지")].reduce(withEarlier, null);
  expect(all.title).toBe("안건지");
  expect(earlierDocs(all).map((one) => one.title)).toEqual(["가정통신문", "회신서"]);
  expect(earlierDocs(all).some((one) => one.earlier)).toBe(false);
});

test("같은 제목은 고친 것이라 바꾸고, 웹 앱·활동은 담지 않는다", () => {
  const fixed = [doc("가정통신문", "처음"), doc("회신서"), doc("가정통신문", "고침")].reduce(withEarlier, null);
  expect(fixed.content).toBe("고침");
  expect(earlierDocs(fixed).map((one) => one.title)).toEqual(["회신서"]);
  expect(withEarlier(doc("글"), { ...doc("앱", "<html>"), docType: "web" }).earlier).toBeUndefined();
  expect(withEarlier({ kind: "activity", title: "퀴즈" }, doc("글")).earlier).toBeUndefined();
});

test("제목만 고쳐 다시 낸 같은 글은 하나만 남긴다", () => {
  expect(earlierDocs(withEarlier(doc("갑신정변", "# 갑신정변\n\n본문"), doc("읽기 자료", "# 읽기 자료\n\n본문")))).toEqual([]);
  expect(earlierDocs(withEarlier(doc("1반 안내", "# 안내\n\n1반 9시"), doc("2반 안내", "# 안내\n\n2반 9시")))).toHaveLength(1);
});

test("손질은 앞 문서에도 한다", () => {
  const fixed = mapDocs(withEarlier(doc("가"), doc("나")), (one) => ({ ...one, content: "손질" }));
  expect([fixed, ...fixed.earlier].map((one) => one.content)).toEqual(["손질", "손질"]);
});

test("다음 턴은 말이 가리킨 문서를 고친다", () => {
  const history = [{ role: "assistant", content: `만들었습니다.\n\n[작성한 문서「체험 회신서」. 버튼]\n체험 회신서 본문\n\n[작성한 문서「체험 가정통신문」. 버튼]\n체험 가정통신문 본문` }];
  expect(priorDocFromHistory(history, "가정통신문에 준비물 넣어 줘")).toMatchObject({ title: "체험 가정통신문", content: "체험 가정통신문 본문" });
  expect(priorDocFromHistory(history, "표를 줄여 줘").title).toBe("체험 회신서");
});

test("발표·시트·홈페이지도 앞의 것을 버리지 않는다. 종류가 다르면 제목이 같아도 다른 것이다", () => {
  const deck = { kind: "deck", title: "물의 순환", pages: [] };
  const sheet = { kind: "sheet", title: "물의 순환", ops: [] };
  const all = [doc("안내문"), deck, sheet].reduce(withEarlier, null);
  expect([all.kind, ...earlierDocs(all).map((one) => one.kind)]).toEqual(["sheet", "document", "deck"]);
  expect(earlierDocs(withEarlier(deck, { ...deck, pages: [1] }))).toEqual([]); // 같은 발표를 고친 것
  const touched = mapDocs(all, (one) => ({ ...one, fixed: true }));
  expect(earlierDocs(touched).map((one) => Boolean(one.fixed))).toEqual([true, false]);
});
