import { chartText, navScreenName, readScreenInputs, readScreenSnapshot, screenHeading, tableText } from "./alterScreenText";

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

describe("표와 차트는 자리대로 읽는다(#812 #903)", () => {
  test("병합 칸이 있는 시간표도 값이 제 요일 열에 붙는다", () => {
    const root = mount(`
      <table>
        <tr><th>구분</th><th>시간</th><th>월</th><th>화</th><th>수</th><th>목</th><th>금</th></tr>
        <tr><td rowspan="2">오전</td><td>1교시</td><td></td><td></td><td></td><td>1학년 과학</td><td></td></tr>
        <tr><td>2교시</td><td></td><td></td><td>2학년 과학</td><td></td><td></td></tr>
        <tr><td rowspan="2">오전2</td><td>3교시</td><td>2학년 과학</td><td></td><td></td><td></td><td></td></tr>
        <tr><td>4교시</td><td></td><td></td><td></td><td></td><td>2학년 과학</td></tr>
      </table>`);
    const lines = tableText(root.querySelector("table") as Element).split("\n");
    expect(lines[0]).toBe("(표 머리글: 구분 | 시간 | 월 | 화 | 수 | 목 | 금)");
    expect(lines[1]).toBe("구분: 오전 · 시간: 1교시 · 목: 1학년 과학");
    expect(lines[2]).toBe("구분: 오전 · 시간: 2교시 · 수: 2학년 과학");
    expect(lines[3]).toBe("구분: 오전2 · 시간: 3교시 · 월: 2학년 과학");
    expect(lines[4]).toBe("구분: 오전2 · 시간: 4교시 · 금: 2학년 과학");
  });

  test("막대 차트는 막대마다 단 날짜·값 설명을 읽는다", () => {
    const root = mount(`
      <section><h3>API 트래픽</h3>
        <div role="img" aria-label="최근 7일 일별 API 요청 수">
          <div><div>4,474</div><div><div title="12/11: 4,474건 · 2명"></div></div><span>12/11</span></div>
          <div><div>19,272</div><div><div title="12/12: 19,272건 · 6명"></div></div><span>12/12</span></div>
        </div>
      </section>`);
    expect(chartText(root.querySelector("[role='img']") as Element)).toBe(
      "최근 7일 일별 API 요청 수(막대마다 날짜: 값)\n12/11: 4,474건 · 2명\n12/12: 19,272건 · 6명"
    );
    const text = readScreenSnapshot(root, "")?.snapshot.items?.[0].fields?.["화면 글자"] || "";
    expect(text).toContain("API 트래픽");
    expect(text).toContain("12/12: 19,272건 · 6명");
    expect(text).not.toMatch(/4,474\s*\n?\s*12\/11\s*\n?\s*19,272/);
  });
});

describe("화면 이름 배지(#806 #812)", () => {
  const items = [
    { name: "일정", path: "/" },
    { name: "수업", path: "/courses", subLink: [{ name: "강의실 현황", path: "/courses/classrooms" }, { name: "전체 목록", path: "/courses/list" }] },
  ];
  test("학원·학교 마디를 떼고 가장 길게 맞는 메뉴 이름을 고른다", () => {
    expect(navScreenName("/alt/dayeval/courses/classrooms", items)).toBe("강의실 현황");
    expect(navScreenName("/alt/dayeval/courses/mentoring/abc", items)).toBe("수업");
    expect(navScreenName("/alt/dayeval/", items)).toBe("일정");
    expect(navScreenName("/alt/dayeval/goals", items)).toBe("");
  });
});
