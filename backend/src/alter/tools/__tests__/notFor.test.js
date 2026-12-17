import manageCourse from "../defs/manageCourse.tool.js";
import { proposeWrite } from "../writeConfirm.js";
import { normalizeNotFor, notForNote, unsupportedAsks } from "../../routing/rules/notFor.js";
import { writeAskRefusal } from "../../routing/rules/writeAsk.js";

describe("쓰기 도구가 하지 않는 일(notFor, #797 #798)", () => {
  test("폐강은 manage_course 일이 아니라고 알아본다. 새 수업 개설은 이제 create_course가 하니 막지 않는다(#1159 P1-11)", () => {
    expect(unsupportedAsks(manageCourse, "2학년 과학 수업을 폐강해 줘. 수강생은 그대로 두고.")[0]).toMatch(/수업 폐강\(수강생을 둔 채 수업만 닫기\)은 Altsis에 없는 기능/);
    // 지우기는 이제 manage_course delete가 한다(#1159 42R).
    expect(unsupportedAsks(manageCourse, "'[피클 시험] 42R 국어' 수업을 삭제해 줘")).toEqual([]);
    expect(unsupportedAsks(manageCourse, "폐강된 걸로 치고 그 수업 지워 줘")).toEqual([]);
    expect(unsupportedAsks(manageCourse, "다음 학기에 '환경 과학' 수업을 화요일 3교시, 정원 15명, 과학실에서 새로 개설해 줘.")).toEqual([]);
  });

  test("이 도구가 하는 일은 막지 않는다", () => {
    for (const said of ["과학 탐구 정원을 25명으로 바꿔 줘", "과학 수업에 이바다 초대해 줘", "내가 개설한 수업 강의실을 과학실로 바꿔 줘", "폐강 말고 정원만 늘려 줘", "과학 수업 시간을 목요일 2교시로 옮겨 줘"]) {
      expect(unsupportedAsks(manageCourse, said)).toEqual([]);
    }
  });

  test("턴 앞 사실은 대안 카드로 바꿔 권하지 말고 요청의 이름을 있는 것처럼 말하지 말라고 적는다", () => {
    const note = notForNote([manageCourse], "과학 수업 폐강해 줘");
    expect(note).toMatch(/\[이번 요청에서 Alter가 하지 않는 일\]/);
    expect(note).toMatch(/「삭제」 버튼/);
    expect(note).toMatch(/이미 있는 것처럼 말하지 마세요/);
    expect(notForNote([manageCourse], "과학 탐구 정원 25명으로")).toBe("");
  });

  test("그래도 부르면 카드를 만들지 않고 돌려보낸다", async () => {
    const result = await proposeWrite(manageCourse, { mode: "chat", userMessage: "2학년 과학 수업을 폐강해 줘. 수강생은 그대로 두고." }, {
      course: "2학년 과학",
      action: "limit",
      limit: 0,
    });
    expect(result.error).toBe("NOT_THIS_TOOL");
    expect(result.summary).toMatch(/수업 운영\(다른 값 바꾸기\) 카드로 대신하지 않습니다/);
  });

  test("잘못 적은 notFor는 서버가 뜰 때 멈춘다", () => {
    expect(() => normalizeNotFor("t", [{ asks: "폐강", say: "x" }])).toThrow(/정규식/);
    expect(() => normalizeNotFor("t", [{ asks: /폐강/, say: " " }])).toThrow(/say/);
  });

  test("#1189 보여 달라고만 한 말에는 새로 만드는 카드를 만들지 않는다", () => {
    const tool = { name: "manage_board", notFor: [] };
    const show = writeAskRefusal(tool, "이 학교 보드 목록을 이름과 글 수까지 표로 보여줘.", { action: "create", name: "새 보드" });
    expect(show.error).toBe("NOT_ASKED");
    expect(show.summary).toMatch(/search_school_data/);
    expect(writeAskRefusal(tool, "새 보드 하나 만들어서 링크 알려 줘", { action: "create" })).toBeNull();
    expect(writeAskRefusal(tool, "공지 써서 링크 알려 줘", { action: "create" })).toBeNull();
    expect(writeAskRefusal(tool, "보드 이름 알려 줘", { action: "rename" })).toBeNull();
    // 리마인더 「알려줘」는 action이 없어 걸리지 않는다.
    expect(writeAskRefusal({ name: "create_reminder", notFor: [] }, "내일 3시에 회의 알려줘", { text: "회의" })).toBeNull();
  });
});
