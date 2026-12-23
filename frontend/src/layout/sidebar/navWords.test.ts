import i18n from "i18n";
import { navT, navTKo } from "./SidebarData";
import { parentNavLinks } from "./parentNav";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("옆 메뉴 이름", () => {
  test("한국어 화면은 전과 같은 글자", () => {
    expect(parentNavLinks({ formArchive: [] } as never).map((link) => link.name)).toEqual(["수업", "문서"]);
    expect(navT("common:nav.boards")).toBe("보드");
    expect(i18n.t("common:shell.todo", { n: 3 })).toBe("할 일 3건");
    expect(i18n.t("common:notif.from", { name: "김별" })).toBe("보낸 사람: 김별");
    expect(i18n.t("common:notif.startsAt", { time: "10:30" })).toBe("10:30 시작");
  });

  test("영어 화면은 영어 이름, Alter에 보내는 이름은 그대로 한국어", async () => {
    await i18n.changeLanguage("en");
    expect(navT("common:nav.boards")).toBe("Boards");
    expect(navTKo("common:nav.boards")).toBe("보드");
    expect(parentNavLinks({ formArchive: [] } as never, navTKo).map((link) => link.name)).toEqual(["수업", "문서"]);
  });
});
