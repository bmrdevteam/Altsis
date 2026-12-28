/**
 * 템플릿 파일(#2804): 파일 이름, JSON 읽기, 결과 요약.
 */
import {
  fileRowNote,
  fileSummary,
  isTitleInUse,
  readJsonFile,
  templateFileName,
} from "./templateFiles";

describe("templateFileName", () => {
  it("파일 이름에 쓸 수 없는 글자를 빼고, 비면 template로 쓴다", () => {
    expect(templateFileName("프로젝트 학교 방식 (고등)")).toBe(
      "프로젝트 학교 방식 (고등).template.json",
    );
    expect(templateFileName('a/b\\c:d*e?"f<g>h|i')).toBe(
      "a b c d e f g h i.template.json",
    );
    expect(templateFileName(" / ")).toBe("template.template.json");
    expect(templateFileName("가".repeat(200))).toHaveLength(
      80 + ".template.json".length,
    );
  });
});

describe("readJsonFile", () => {
  it("JSON 파일을 읽고, JSON이 아니면 던진다", async () => {
    await expect(
      readJsonFile(new File(['{"title":"기안"}'], "a.json")),
    ).resolves.toEqual({ title: "기안" });
    await expect(
      readJsonFile(new File(["{ not json"], "b.json")),
    ).rejects.toBeTruthy();
  });
});

describe("결과", () => {
  it("요약은 들어간 것·건너뛴 것을 늘 적고 실패는 있을 때만 적는다(이름 검사에 멈춘 것은 세지 않는다)", () => {
    const rows = (...statuses: any[]) => statuses.map((status) => ({ status }));
    expect(fileSummary(rows("done", "done", "skipped", "check"))).toBe(
      "들어간 것 2 · 건너뛴 것 1",
    );
    expect(fileSummary(rows("failed"))).toBe(
      "들어간 것 0 · 건너뛴 것 0 · 실패 1",
    );
  });

  it("줄 끝의 글", () => {
    expect(
      (["done", "skipped", "failed", "check"] as const).map((status) => fileRowNote(status)),
    ).toEqual(["넣음", "건너뜀 · 이미 있음", "실패", "이름 검사"]);
  });

  it("기본 템플릿을 맞춘 결과는 한 일마다 센다", () => {
    const rows = [
      { action: "add", status: "done" },
      { action: "add", status: "done" },
      { action: "remove", status: "done" },
      { action: "update", status: "failed" },
    ] as const;
    expect(fileSummary([...rows])).toBe("넣은 것 2 · 뺀 것 1 · 실패 1");
    expect(rows.map(({ status, action }) => fileRowNote(status, action))).toEqual(
      ["넣음", "넣음", "뺌", "실패"],
    );
  });

  it("같은 이름이 있어 거절된 것만 건너뜀으로 본다", () => {
    const err = (status: number, message: string) => ({
      response: { status, data: { message } },
    });
    expect(isTitleInUse(err(409, "TITLE_IN_USE"))).toBe(true);
    expect(isTitleInUse(err(409, "TEMPLATE_NAME_CHECK_FOUND"))).toBe(false);
    expect(isTitleInUse(err(400, "TITLE_IN_USE"))).toBe(false);
    expect(isTitleInUse(new Error("network"))).toBe(false);
  });
});
