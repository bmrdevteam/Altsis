import { renderToStaticMarkup } from "react-dom/server";
import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import UserTextTrans from "./UserTextTrans";

test("사람이 쓴 제목의 꺾쇠가 태그로 읽히지 않는다(#2597)", async () => {
  const i18n = i18next.createInstance();
  await i18n.use(initReactI18next).init({ lng: "ko", interpolation: { escapeValue: false }, resources: { ko: { t: { del: "<b>{{title}}</b> 문서를 정말 삭제하시겠습니까?" } } } });
  const html = renderToStaticMarkup(
    <UserTextTrans i18n={i18n} ns="t" i18nKey="del" values={{ title: "<1단원> A & B" }} components={{ b: <strong /> }} />
  );
  expect(html).toBe("<strong>&lt;1단원&gt; A &amp; B</strong> 문서를 정말 삭제하시겠습니까?");
});
