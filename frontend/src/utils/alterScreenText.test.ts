import {
  chartText,
  navScreenName,
  openPopupRoot,
  readOpenPopupSnapshot,
  readScreenInputs,
  readScreenSelections,
  readScreenSnapshot,
  screenHeading,
  tableText,
  withOpenPopup,
  withScreenText,
} from "./alterScreenText";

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
    expect(screenHeading(mount("<h2>대시보드</h2>"), "#대시보드")).toBe("대시보드");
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

describe("눌린 필터를 선택 상태로 읽는다(#963)", () => {
  const dashboard = (period: string, scope: string) =>
    mount(`
      <div role="toolbar" aria-label="대시보드 필터">
        <span>기간</span>
        <div role="group" aria-label="기간 선택">
          ${["7일", "14일", "30일"].map((p) => `<button aria-pressed="${p === period}">${p}</button>`).join("")}
        </div>
        <span>범위</span>
        <div role="group" aria-label="집계 범위">
          ${["이 학교", "아카데미"].map((p) => `<button aria-pressed="${p === scope}">${p}</button>`).join("")}
        </div>
      </div>
      <section aria-label="API 트래픽"><h3>API 트래픽<span>아카데미 전체 · 최근 30일</span></h3><div>총 요청 33,251</div></section>`);

  test("대시보드 기간·범위는 눌린 버튼 값이고, 카드 제목은 화면 이름이 되지 않는다", () => {
    const out = readScreenSnapshot(dashboard("30일", "이 학교"), "#대시보드");
    const fields = out?.snapshot.items?.[0].fields || {};
    expect(Object.keys(fields)[0]).toBe("선택 상태");
    expect(fields["선택 상태"]).toBe("기간 선택: 30일\n집계 범위: 이 학교");
    expect(out?.label).toBe("대시보드");
    expect(out?.snapshot.summary).toContain("선택 상태");
  });

  test("감사 로그 기간 7일이 눌려 있으면 오늘이 아니라 7일이다", () => {
    const root = mount(`
      <h3>Alter 감사 로그</h3>
      <div role="group" aria-label="기간">
        <button aria-pressed="false">오늘</button><button aria-pressed="true">7일</button><button aria-pressed="false">30일</button>
        <button aria-pressed="false">직접</button>
      </div><div>호출 199</div>`);
    expect(readScreenSelections(root)).toEqual(["기간: 7일"]);
  });

  test("눌린 것이 없으면 선택 상태를 넣지 않는다", () => {
    const out = readScreenSnapshot(mount(`<div><h2>학교 관리</h2><button>저장</button></div>`), "");
    expect(Object.keys(out?.snapshot.items?.[0].fields || {})).toEqual(["화면 글자"]);
  });
});

describe("열린 팝업을 먼저 읽는다(#965)", () => {
  const page = () => {
    const doc = document.createElement("div");
    doc.innerHTML = `
      <div id="content"><h2>학교 관리</h2><table><tr><td>2026</td><td>1학기</td></tr><tr><td>2026</td><td>2학기</td></tr></table></div>
      <div data-editor-popup>
        <div data-popup-title>2026 2학기 자세히</div>
        <button data-alter-skip>Alter</button>
        <div>기간 2026-09-01 ~ 2027-02-12</div><div>상태 활성화됨</div>
      </div>`;
    return doc;
  };

  test("팝업 제목과 팝업 안 글자만 읽고, Alter 버튼 글자는 뺀다", () => {
    const doc = page();
    const root = openPopupRoot(doc);
    const out = readOpenPopupSnapshot(root);
    expect(out?.label).toBe("2026 2학기 자세히");
    expect(out?.snapshot.summary).toContain("「2026 2학기 자세히」 팝업이 열려 있어");
    const item = out?.snapshot.items?.[0];
    expect(item?.title).toBe("열린 팝업: 2026 2학기 자세히");
    expect(Object.keys(item?.fields || {})[0]).toBe("팝업 제목");
    expect(item?.fields?.["팝업 제목"]).toBe("2026 2학기 자세히");
    expect(out?.snapshot.summary).toContain("다른 탭을 열면 보인다고");
    const text = item?.fields?.["화면 글자"] || "";
    expect(text).toContain("2026-09-01 ~ 2027-02-12");
    expect(text).not.toContain("1학기");
    expect(text).not.toMatch(/(^|\n)Alter(\n|$)/);
  });

  test("팝업이 없으면 null이고 화면 데이터는 그대로다", () => {
    const doc = document.createElement("div");
    doc.innerHTML = `<div id="content"><h2>학교 관리</h2></div>`;
    expect(openPopupRoot(doc)).toBeNull();
    expect(readOpenPopupSnapshot(null)).toBeNull();
    const base = { summary: "학기 목록", items: [{ title: "학기", fields: { a: "1" } }] };
    expect(withOpenPopup(base as any, null)).toBe(base);
  });

  test("팝업 항목이 화면 데이터 앞에 오고 개수가 하나 는다", () => {
    const popup = readOpenPopupSnapshot(openPopupRoot(page()))?.snapshot || null;
    const base = { summary: "학기 목록 2건", items: [{ title: "2026 1학기", fields: {} }, { title: "2026 2학기", fields: {} }], totalCount: 2 };
    const out = withOpenPopup(base as any, popup);
    expect(out?.items?.[0].title).toBe("열린 팝업: 2026 2학기 자세히");
    expect(out?.items).toHaveLength(3);
    expect(out?.totalCount).toBe(3);
    expect(out?.summary).toMatch(/^열린 팝업이 첫 항목/);
    expect(withOpenPopup(null, popup)).toBe(popup);
  });
});

describe("큰 표와 잘린 화면(#967)", () => {
  const userRows = (n: number) =>
    Array.from({ length: n }, (_v, i) => {
      const auth = i === 1 ? "매니저" : i === 0 ? "멤버" : "관리자";
      const name = i < 2 ? "매니저" : `사용자${i}`;
      return `<tr><td><input type="checkbox" /></td><td>${auth}</td><td>${name}</td><td>user${i}</td><td>자세히</td></tr>`;
    }).join("");

  test("행이 많은 표는 머리글을 한 번만 적고, 빈 열을 빼고, 행 수를 적는다", () => {
    const root = mount(`<table><tr><th></th><th>등급</th><th>이름</th><th>ID</th><th>자세히</th></tr>${userRows(50)}</table>`);
    const lines = tableText(root.querySelector("table") as Element).split("\n");
    expect(lines[0]).toBe("(표 머리글: 등급 | 이름 | ID | 자세히)");
    expect(lines[1]).toBe("(행 50개. 한 줄이 한 행이고 값은 머리글 차례, 빈 값은 -)");
    expect(lines[2]).toBe("멤버 | 매니저 | user0 | 자세히");
    expect(lines[3]).toBe("매니저 | 매니저 | user1 | 자세히");
    expect(lines).toHaveLength(52);
    expect(lines.join("\n").length).toBeLessThan(2000);
  });

  test("작은 표는 예전처럼 값마다 머리글을 붙인다", () => {
    const root = mount(`<table><tr><th>등급</th><th>이름</th></tr>${"<tr><td>멤버</td><td>가</td></tr>".repeat(12)}</table>`);
    expect(tableText(root.querySelector("table") as Element).split("\n")[1]).toBe("등급: 멤버 · 이름: 가");
  });

  test("화면 글자가 한도를 넘으면 잘렸다고 맨 앞에 알린다", () => {
    const long = mount(`<p>${"가".repeat(12000)}</p>`);
    const fields = readScreenSnapshot(long, "")?.snapshot.items?.[0].fields || {};
    expect(Object.keys(fields)[0]).toBe("읽은 범위");
    expect(fields["읽은 범위"]).toMatch(/^화면 글자 12,000자 중 앞 9,000자만 실었습니다/);
    const short = readScreenSnapshot(mount("<p>짧은 화면</p>"), "")?.snapshot.items?.[0].fields || {};
    expect(short["읽은 범위"]).toBeUndefined();
  });
});

// #1025: 수강 현황 0건 목록이 표 머리글을 보내지 않아 "컬럼 정보 없음"으로 답했다.
describe("등록한 화면 데이터가 0건이면 보이는 글자를 덧붙인다", () => {
  const screen = readScreenSnapshot(
    mount("<table><tr><th>No</th><th>교과</th><th>수업명</th></tr></table>"),
    ""
  );

  test("0건이면 화면 글자를 싣고, 개수는 그대로 둔다", () => {
    const base = { summary: "수강 현황 — 불러온 수업 0건", items: [], totalCount: 0 };
    const out = withScreenText(base as any, screen);
    expect(out?.items).toHaveLength(1);
    expect(out?.items?.[0].title).toBe("지금 보이는 화면 글자");
    expect(out?.items?.[0].fields?.["화면 글자"]).toContain("교과");
    expect(out?.totalCount).toBe(0);
    expect(out?.summary).toContain("머리글·탭 이름은 그 글자로 답하세요");
  });

  test("항목이 있으면 그대로, 등록이 없으면 화면 글자만", () => {
    const base = { summary: "목록", items: [{ title: "가", fields: {} }], totalCount: 1 };
    expect(withScreenText(base as any, screen)).toBe(base);
    expect(withScreenText(base as any, null)).toBe(base);
    expect(withScreenText(null, screen)).toBe(screen?.snapshot);
  });
});

describe("tableText header row (#1025)", () => {
  it("uses the th row as headers, not the search row above it, and says 0 rows", () => {
    document.body.innerHTML = `<table><thead>
      <tr><td colspan="3">검색</td></tr>
      <tr><td colspan="3"></td></tr>
      <tr><th>취소</th><th>No</th><th>수업명</th></tr>
      </thead><tbody><tr><td colspan="3">수강 신청한 수업이 없습니다</td></tr></tbody></table>`;
    expect(tableText(document.querySelector("table") as Element).split("\n")).toEqual([
      "검색",
      "수강 신청한 수업이 없습니다",
      "(표 머리글: 취소 | No | 수업명)",
      "(행 0개)",
    ]);
  });

  it("does not count an empty input row as a row (#2442)", () => {
    document.body.innerHTML = `<table><tr><th>순서</th><th>제목</th><th>주소</th><th>수정</th></tr>
      <tr><td></td><td><input placeholder="제목" /></td><td><input placeholder="주소 예시: https://www.naver.com" /></td><td><button></button></td></tr></table>`;
    expect(tableText(document.querySelector("table") as Element).split("\n")).toEqual([
      "(새 항목 입력 행 1개는 행으로 세지 않음)",
      "(표 머리글: 순서 | 제목 | 주소 | 수정)",
      "(행 0개)",
    ]);
  });

  it("does not count the editable table's add row (#2442)", () => {
    document.body.innerHTML = `<table><thead><tr><th>순서</th><th>제목</th><th>주소</th><th>수정</th></tr></thead>
      <tbody><tr data-alter-add-row><td></td><td><input /></td><td><input /></td><td><span>추가</span></td></tr></tbody></table>`;
    expect(tableText(document.querySelector("table") as Element).split("\n")).toEqual([
      "(새 항목 입력 행 1개는 행으로 세지 않음)",
      "(표 머리글: 순서 | 제목 | 주소 | 수정)",
      "(행 0개)",
    ]);
  });

  it("reads a header-only table as headers", () => {
    document.body.innerHTML = `<table><tr><th>취소</th><th>No</th></tr></table>`;
    expect(tableText(document.querySelector("table") as Element)).toBe("(표 머리글: 취소 | No)\n(행 0개)");
  });
});
