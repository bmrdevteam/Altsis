import i18n from "i18n";
import en from "i18n/locales/en/notice.json";
import { shownNotification } from "./notificationText";

const invited = {
  category: "수업 초대",
  title: "물리 수업에 초대되었습니다",
  description: "김교사님이 물리 수업에 초대하였습니다.",
  fromUserId: "teacher1",
  fromUserName: "김교사",
  i18n: {
    category: { key: "cat.classInvitation", params: {} },
    title: { key: "class.invited.title", params: { classTitle: "물리" } },
    description: { key: "class.invited.description", params: { userName: "김교사", classTitle: "물리" } },
  },
};
const system = { fromUserId: "system", fromUserName: "시스템" };

afterAll(async () => {
  await i18n.changeLanguage("ko");
});

describe("한국어 화면: 저장된 글 그대로", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("ko");
  });

  test("i18n이 있어도 사전을 거치지 않는다", () => {
    expect(shownNotification(invited)).toEqual({
      category: invited.category,
      title: invited.title,
      description: invited.description,
      fromUserName: "김교사",
    });
  });

  test("저장된 글이 사전 글과 달라도 저장된 글이다", () => {
    const shown = shownNotification({ ...invited, ...system, title: "옛 문구", category: "옛 분류" });
    expect(shown.title).toBe("옛 문구");
    expect(shown.category).toBe("옛 분류");
    expect(shown.fromUserName).toBe("시스템");
  });
});

describe("영어 화면", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  test("키가 사전에 있으면 사전으로 그리고 값을 끼운다", () => {
    expect(shownNotification(invited)).toEqual({
      category: en.cat.classInvitation,
      title: en.class.invited.title.replace("{{classTitle}}", "물리"),
      description: en.class.invited.description.replace("{{userName}}", "김교사").replace("{{classTitle}}", "물리"),
      fromUserName: "김교사",
    });
    expect(shownNotification(invited).title).not.toMatch(/[가-힣]{3,}/);
  });

  test("수 값과 값 없는 문장", () => {
    const shown = shownNotification({
      title: "가정통신문 · 「2차 승인」승인됨",
      description: "다음: 「다음」승인 대기",
      i18n: {
        title: { key: "approval.title.stepApprovedNth", params: { head: "가정통신문", n: 2 } },
        description: { key: "approval.desc.nextWaitingDefault" },
      },
    });
    expect(shown.title).toBe(en.approval.title.stepApprovedNth.replace("{{head}}", "가정통신문").replace("{{n}}", "2"));
    expect(shown.description).toBe(en.approval.desc.nextWaitingDefault);
  });

  test("값은 글자 그대로 끼운다(이스케이프·다시 풀기 없음)", () => {
    const classTitle = "<b>A&B</b> {{userName}} $t(common:action.save)";
    const shown = shownNotification({ title: "x", i18n: { title: { key: "class.invited.title", params: { classTitle } } } });
    expect(shown.title).toBe(en.class.invited.title.replace("{{classTitle}}", () => classTitle));
  });

  test("칸마다 따로: 키가 있는 칸만 사전, 나머지는 저장 글", () => {
    const shown = shownNotification({
      category: "3학년 게시판",
      title: "[새 게시글] 소풍 안내",
      description: "직접 쓴 설명",
      i18n: { title: { key: "post.new.title", params: { title: "소풍 안내" } } },
    });
    expect(shown.category).toBe("3학년 게시판");
    expect(shown.title).toBe(en.post.new.title.replace("{{title}}", "소풍 안내"));
    expect(shown.description).toBe("직접 쓴 설명");
  });

  test("옛 알림·직접 보낸 알림(i18n 없음)은 저장 글", () => {
    const old = { category: "수업 초대", title: "물리 수업에 초대되었습니다", description: "설명", fromUserId: "t1", fromUserName: "김교사" };
    expect(shownNotification(old)).toEqual({ category: old.category, title: old.title, description: old.description, fromUserName: "김교사" });
    expect(shownNotification({ ...old, i18n: null }).title).toBe(old.title);
    expect(shownNotification({ title: "제목만" })).toEqual({ category: undefined, title: "제목만", description: undefined, fromUserName: undefined });
  });

  test("사전에 없는 키·문장이 아닌 키·값이 모자란 키는 저장 글", () => {
    const stored = "저장된 제목";
    const titled = (title: unknown) => shownNotification({ title: stored, i18n: { title: title as never } }).title;
    expect(titled({ key: "no.such.key", params: {} })).toBe(stored);
    expect(titled({ key: "class.invited", params: {} })).toBe(stored);
    expect(titled({ key: "class.invited.title", params: {} })).toBe(stored);
    expect(titled({ key: "class.invited.title", params: { classTitle: { a: 1 } } })).toBe(stored);
    expect(titled({ key: "", params: {} })).toBe(stored);
    expect(titled({ key: 3 })).toBe(stored);
    expect(titled({})).toBe(stored);
  });

  test("다른 영역의 키는 무시한다", () => {
    const stored = "저장된 제목";
    const titled = (key: string) => shownNotification({ title: stored, i18n: { title: { key } } }).title;
    expect(i18n.exists("common:action.save")).toBe(true);
    expect(titled("common:action.save")).toBe(stored);
    expect(titled("notice:cat.board")).toBe(stored);
    expect(titled("action.save")).toBe(stored);
    expect(titled("notif.system")).toBe(stored);
  });

  test("「시스템」은 서버가 넣은 보낸 사람일 때만 영어로", () => {
    expect(shownNotification({ title: "t", ...system }).fromUserName).toBe("System");
    expect(shownNotification({ title: "t", fromUserId: "teacher1", fromUserName: "시스템" }).fromUserName).toBe("시스템");
    expect(shownNotification({ title: "t", fromUserId: "system", fromUserName: "김교사" }).fromUserName).toBe("김교사");
    expect(shownNotification({ title: "t", fromUserName: "시스템" }).fromUserName).toBe("시스템");
  });
});
