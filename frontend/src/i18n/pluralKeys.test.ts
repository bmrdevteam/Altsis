import i18n from "i18n";
import { describeActivationResult } from "components/userActivation/userActivation";
import { goalItemValue } from "pages/goals/goalItemLabel";
import { emptyRequiredMessage } from "utils/syllabusRequired";
import { avgOfFinalKey, avgOfKey, outOfKey, quizScoreKey, scoreCompactKey, scoreOfKey, starKey } from "pages/boards/altBoard/pointsKeys";

/* 수가 끼는 영어 문구는 …One/…Many 두 키로 가른다. 한국어는 두 키가 같은 글자여야 한다(한국어 화면은 달라지지 않는다). */
const NAMESPACES = ["admin", "alter", "boards", "common", "courses", "editor", "forms", "notice", "owner", "pages", "settings"];
type TNode = { [key: string]: string | TNode };
const flat = (node: TNode, prefix = ""): [string, string][] =>
  Object.entries(node).flatMap(([key, value]) => (typeof value === "string" ? [[prefix + key, value] as [string, string]] : flat(value, `${prefix}${key}.`)));
const bundle = (lang: string, ns: string) => new Map(flat(i18n.getResourceBundle(lang, ns) as TNode));

describe("단수·복수 키(…One/…Many)", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("One이 있으면 Many도 있고, 한국어는 두 키가 같은 글자다", () => {
    let pairs = 0;
    for (const ns of NAMESPACES) {
      const ko = bundle("ko", ns);
      const en = bundle("en", ns);
      for (const [key, value] of ko) {
        if (!key.endsWith("One")) continue;
        const many = `${key.slice(0, -3)}Many`;
        const base = ko.get(key.slice(0, -3));
        // 원래 키에서 가른 짝만 본다(「한 명」과 「여러 명」이 뜻부터 다른 옛 짝은 빼고).
        if (!ko.has(many) || base === undefined) continue;
        pairs += 1;
        expect(`${ns}:${key} ${value}`).toBe(`${ns}:${key} ${base}`);
        expect(`${ns}:${many} ${ko.get(many)}`).toBe(`${ns}:${many} ${base}`);
        expect(en.has(key) && en.has(many)).toBe(true);
      }
    }
    expect(pairs).toBeGreaterThan(90);
  });

  test("한국어 화면은 수와 상관없이 전과 같은 글자", () => {
    expect(describeActivationResult(true, 1, [])).toBe("1명을 활성화했습니다.");
    expect(describeActivationResult(false, 3, [])).toBe("3명을 비활성화했습니다.");
    expect(goalItemValue("1과목")).toBe("1과목");
    expect(goalItemValue("3건")).toBe("3건");
    expect(emptyRequiredMessage(1)).toBe("강의계획서의 필수 칸 1개를 채워 주세요.");
  });

  test("영어 화면은 1일 때 단수, 그 밖은 복수", async () => {
    await i18n.changeLanguage("en");
    expect(describeActivationResult(true, 1, [])).toBe("Activated 1 user.");
    expect(describeActivationResult(true, 2, [])).toBe("Activated 2 users.");
    expect(describeActivationResult(false, 1, [])).toBe("Deactivated 1 user.");
    expect(goalItemValue("1과목")).toBe("1 course");
    expect(goalItemValue("3과목")).toBe("3 courses");
    expect(goalItemValue("1건")).toBe("1 entry");
    expect(emptyRequiredMessage(1)).toBe("Fill in the 1 required syllabus field.");
    expect(emptyRequiredMessage(0)).toBe("Fill in the 0 required syllabus fields.");
  });

  test("만점·상한이 1일 수 있는 문구: 한국어는 그대로, 영어는 1일 때 단수", async () => {
    const score = (max: number) => i18n.t(scoreOfKey(max), { score: 1, max });
    expect([score(1), score(10)]).toEqual(["1 / 1점", "1 / 10점"]);
    expect(i18n.t(`forms:${quizScoreKey(1)}`, { score: 1, total: 1 })).toBe("점수: 1 / 1점");
    expect(i18n.t(`forms:${starKey(1)}`, { n: 1 })).toBe("1점");
    expect(i18n.t("editor:fileCell.maxFilesOne", { max: 1 })).toBe("최대 1개까지 첨부할 수 있습니다.");
    await i18n.changeLanguage("en");
    expect([score(1), score(10)]).toEqual(["1 / 1 pt", "1 / 10 pts"]);
    expect(i18n.t(scoreCompactKey(1), { score: 0, max: 1 })).toBe("0/1 pt");
    expect([i18n.t(outOfKey(1), { max: 1 }), i18n.t(outOfKey(5), { max: 5 })]).toEqual(["/ 1 pt", "/ 5 pts"]);
    expect([i18n.t(avgOfKey(1), { max: 1 }), i18n.t(avgOfFinalKey("1"), { max: "1" })]).toEqual(["/ 1 pt average", "/ 1 pt average (confirmed)"]);
    expect(i18n.t(`forms:${quizScoreKey(1)}`, { score: 1, total: 1 })).toBe("Score: 1 / 1 pt");
    expect([i18n.t(`forms:${starKey(1)}`, { n: 1 }), i18n.t(`forms:${starKey(3)}`, { n: 3 })]).toEqual(["1 star", "3 stars"]);
    expect(i18n.t("editor:fileCell.maxFilesOne", { max: 1 })).toBe("You can attach up to 1 file.");
    expect(i18n.t("settings:skill.perUserOne", { n: 1 })).toBe("Each person can create up to 1 skill.");
    expect(i18n.t("common:srv.BULK_APPROVE_MAX", { n: 1 })).toBe("Too many items at once. Maximum: 1.");
  });
});
