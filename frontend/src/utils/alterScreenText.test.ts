import { readScreenInputs, readScreenSnapshot, screenHeading } from "./alterScreenText";

const mount = (html: string) => {
  const root = document.createElement("div");
  root.id = "content";
  root.innerHTML = html;
  return root;
};

describe("등록하지 않은 화면 읽기(#806 #812)", () => {
  test("메뉴·Alter 패널은 빼고 본문 글자와 표를 읽는다", () => {
    const root = mount(`
      <div><div data-alter-skip><span>캘린더 메뉴</span></div>
      <div><h2>학교 관리</h2>
        <table><tr><td>2026</td><td>2학기</td><td>2026-09-01 ~ 2027-02-12</td><td>활성화됨</td></tr></table>
      </div></div>`);
    const out = readScreenSnapshot(root, "#%ED%95%99%EA%B8%B0");
    expect(out?.label).toBe("학교 관리 · 학기");
    const text = out?.snapshot.items?.[0].fields?.["화면 글자"] || "";
    expect(text).toContain("2026-09-01 ~ 2027-02-12");
    expect(text).not.toContain("캘린더 메뉴");
  });

  test("입력 칸 값과 켜고 끄기를 이름과 함께 적는다", () => {
    const root = mount(`
      <div><label for="lim">사용자 일일 Alt 한도</label><input id="lim" value="10000" />
      <label><input type="checkbox" checked />AI 기능 활성화</label>
      <input type="password" value="secret" /></div>`);
    expect(readScreenInputs(root)).toEqual(["사용자 일일 Alt 한도: 10000", "AI 기능 활성화: 켜짐"]);
  });

  test("읽을 것이 없으면 null, 제목 없으면 탭만", () => {
    expect(readScreenSnapshot(mount("<div></div>"), "")).toBeNull();
    expect(screenHeading(mount("<div>표</div>"), "#사용자")).toBe("사용자");
  });
});
