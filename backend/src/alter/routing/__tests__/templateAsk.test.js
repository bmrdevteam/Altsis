import { KEEPS_TEMPLATE_RE, usesSavedTemplate } from "../rules/templateAsk.js";

test("템플릿에·템플릿으로 저장은 화면에서 하는 일로 안내한다(#2870)", () => {
  expect(KEEPS_TEMPLATE_RE.test("활동지를 '나만' 템플릿에 저장해 줘")).toBe(true);
  expect(KEEPS_TEMPLATE_RE.test("이 문서를 템플릿으로 저장해 줘")).toBe(true);
  expect(KEEPS_TEMPLATE_RE.test("기억에 있는 안내문을 템플릿 목록으로 옮길 수 있어?")).toBe(true);
  expect(KEEPS_TEMPLATE_RE.test("템플릿 저장 경로를 단계로 알려 줘")).toBe(true);
  expect(KEEPS_TEMPLATE_RE.test("상담 템플릿으로 안내문 써 줘")).toBe(false);
  expect(usesSavedTemplate("상담 템플릿으로 안내문 써 줘")).toBe(true);
});
