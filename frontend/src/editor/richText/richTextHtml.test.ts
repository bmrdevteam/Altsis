import {
  isSupportedRichHtml,
  joinRichLines,
  prepareRichHtml,
  richTextLines,
  pastedTablesToLines,
} from "./richTextHtml";

describe("isSupportedRichHtml", () => {
  test("빈 값과 보통 글은 담을 수 있다", () => {
    expect(isSupportedRichHtml("")).toBe(true);
    expect(isSupportedRichHtml(null)).toBe(true);
    expect(isSupportedRichHtml("학생 이름")).toBe(true);
  });

  test("굵게·기울임·밑줄·취소선과 줄바꿈을 담을 수 있다", () => {
    expect(
      isSupportedRichHtml("<b>가</b><i>나</i><u>다</u><s>라</s><strong>마</strong><em>바</em><br>사")
    ).toBe(true);
  });

  test("브라우저 입력이 남긴 줄 요소를 담을 수 있다", () => {
    expect(isSupportedRichHtml("첫 줄<div>둘째 줄</div><div><br></div><div>넷째 줄</div>")).toBe(true);
    expect(isSupportedRichHtml("<p>가</p><p>나</p>")).toBe(true);
  });

  test("색·크기·글꼴을 준 span을 담을 수 있다", () => {
    expect(
      isSupportedRichHtml('<span style="color: #e03131; font-size: 20px">빨강</span>')
    ).toBe(true);
  });

  test("그림·표·목록·링크·글꼴 태그는 담지 못한다", () => {
    expect(isSupportedRichHtml('<img src="a.png">')).toBe(false);
    expect(isSupportedRichHtml("<table><tr><td>가</td></tr></table>")).toBe(false);
    expect(isSupportedRichHtml("<ul><li>가</li></ul>")).toBe(false);
    expect(isSupportedRichHtml('<a href="https://example.com">가</a>')).toBe(false);
    expect(isSupportedRichHtml('<font color="red">가</font>')).toBe(false);
  });

  test("꾸민 줄, 겹친 줄, 다른 style은 담지 못한다", () => {
    expect(isSupportedRichHtml('<div style="text-align: center">가</div>')).toBe(false);
    expect(isSupportedRichHtml("<div><div>가</div></div>")).toBe(false);
    expect(isSupportedRichHtml('<span style="background-color: yellow">가</span>')).toBe(false);
    expect(isSupportedRichHtml('<span class="x">가</span>')).toBe(false);
    expect(isSupportedRichHtml('<b style="color: red">가</b>')).toBe(false);
  });
});

describe("prepareRichHtml", () => {
  test("빈 줄의 br을 걷는다", () => {
    expect(prepareRichHtml("가<div><br></div><div>나</div>")).toBe(
      "가<div></div><div>나</div>"
    );
  });

  test("글 사이의 br은 그대로 둔다", () => {
    expect(prepareRichHtml("가<br>나")).toBe("가<br>나");
  });

  test("빈 값은 빈 문자열이다", () => {
    expect(prepareRichHtml(null)).toBe("");
  });
});

describe("joinRichLines", () => {
  test("줄을 br로 잇는다", () => {
    expect(joinRichLines(["가", "<strong>나</strong>"])).toBe("가<br><strong>나</strong>");
    expect(joinRichLines([""])).toBe("");
    expect(joinRichLines(["가", "", "나"])).toBe("가<br><br>나");
  });
});

describe("richTextLines", () => {
  test("div 줄과 br 줄이 같은 줄 목록이 된다", () => {
    expect(richTextLines("가<div>나</div><div><br></div><div>다</div>")).toEqual([
      "가",
      "나",
      "",
      "다",
    ]);
    expect(richTextLines("가<br>나<br><br>다")).toEqual(["가", "나", "", "다"]);
  });

  test("서식은 줄에 영향을 주지 않는다", () => {
    expect(richTextLines("<b>가</b>나<div><i>다</i></div>")).toEqual(["가나", "다"]);
  });

  test("줄 요소로 시작하면 빈 줄을 앞에 만들지 않는다", () => {
    expect(richTextLines("<div>가</div><div>나</div>")).toEqual(["가", "나"]);
  });
});

describe("pastedTablesToLines", () => {
  test("엑셀에서 온 여러 칸은 줄마다 한 줄로, 칸 사이는 빈칸으로 잇는다", () => {
    const html = "<table><tr><td>이름</td><td><b>점수</b></td></tr><tr><td>가<br>나</td><td>90</td></tr></table>";
    expect(pastedTablesToLines(html)).toBe("<p>이름 <b>점수</b></p><p>가 나 90</p>");
  });
  test("표가 없으면 손대지 않는다", () => {
    expect(pastedTablesToLines("<p>글</p>")).toBe("<p>글</p>");
  });
});
