/**
 * 활동 「문항」 판정(utils/formQuestions.js)을 지킨다.
 * - 안내 글(content)은 문항이 아니다. 활동 탭 카드(frontend AltSheetView.tsx 「N개 항목」)와 같은 규칙.
 * - 문항 수를 손으로 세는 코드(… !== "content").length)를 새로 적지 않는다. read_activity가 이 규칙을 빠뜨려
 *   안내 글까지 문항으로 셌다(계약 시험 forms.contract.test.js가 찾음).
 * - Alter 쪽(src/alter, services/alterSearch*)은 안내 글 판정을 직접 적지 않고 이 모듈을 쓴다.
 */
import fs from "fs";
import path from "path";
import { countFormQuestions, formQuestions, isFormQuestion } from "../../src/utils/formQuestions.js";

const root = path.resolve(__dirname, "../../src");

const sourceFiles = () => {
  const files = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (name === "node_modules" || name === "__tests__" || name === "eval") continue;
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".js")) files.push(full);
    }
  };
  walk(root);
  return files;
};

const FIELDS = [
  { type: "content", label: "안내" },
  { type: "textarea", label: "감상" },
  { type: "radio", label: "별점", options: ["1", "2"] },
];

describe("활동 문항 판정", () => {
  it("안내 글은 문항이 아니고, 활동이든 칸 목록이든 같은 수를 센다", () => {
    expect(isFormQuestion(FIELDS[0])).toBe(false);
    expect(isFormQuestion(FIELDS[1])).toBe(true);
    expect(isFormQuestion(null)).toBe(false);
    expect(countFormQuestions({ fields: FIELDS })).toBe(2);
    expect(countFormQuestions(FIELDS)).toBe(2);
    expect(countFormQuestions(undefined)).toBe(0);
    expect(formQuestions(FIELDS).map((field) => field.label)).toEqual(["감상", "별점"]);
  });

  it("문항 수를 안내 글 판정으로 손수 세는 코드가 없다", () => {
    // questionLines는 안내 글까지 번호를 매긴 목록이라 그 길이는 문항 수가 아니다(read_activity가 이렇게 셌다).
    const handCounted = sourceFiles().filter((file) => {
      const text = fs.readFileSync(file, "utf8");
      return /!==?\s*["']content["']\s*\)\s*\.length/.test(text) || /questionLines\([^)]*\)\.length/.test(text);
    });
    expect(handCounted.map((file) => path.relative(root, file))).toEqual([]);
  });

  it("Alter 쪽 코드는 안내 글 판정을 직접 적지 않고 공유 판정을 쓴다", () => {
    const alterSide = sourceFiles().filter((file) => {
      const rel = path.relative(root, file);
      return rel.startsWith(`alter${path.sep}`) || /^services[\\/]alterSearch/.test(rel);
    });
    const handWritten = alterSide.filter((file) => /\.type\s*!==?\s*["']content["']/.test(fs.readFileSync(file, "utf8")));
    expect(handWritten.map((file) => path.relative(root, file))).toEqual([]);
  });
});
