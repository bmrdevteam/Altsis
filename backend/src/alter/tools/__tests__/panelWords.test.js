/**
 * Alter 패널이 다른 언어 화면에서 바꿔 그리는 서버 고정 이름의 계약.
 *
 * 서버는 확인 카드의 항목 이름표·제목과 생각 과정의 단계 글을 한국어로 만든다(바꾸지 않는다). 화면은 그리는 자리에서만
 * 「한국어 글 전체 → 사전 키」 대응표(frontend/src/layout/navbar/alterUi/serverWords.json)로 바꾼다.
 * 서버 코드에 새 고정 이름이 생겼는데 대응표에 없으면 영어 화면에 한국어가 그대로 보이므로, 여기서 서버 소스를 읽어 맞춰 본다.
 * 값이 끼는 이름(`문항 ${n}`)과 사용자·학교가 지은 이름(양식 칸 이름)은 대상이 아니다.
 */
import { readdirSync, readFileSync } from "fs";
import { join } from "path";

const SRC = join(process.cwd(), "src");
const FRONT = join(process.cwd(), "../frontend/src");
const words = JSON.parse(readFileSync(join(FRONT, "layout/navbar/alterUi/serverWords.json"), "utf8"));
const dict = (lng) => JSON.parse(readFileSync(join(FRONT, `i18n/locales/${lng}/alter.json`), "utf8"));
const HANGUL = /[가-힣]/;

const sourceFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return ["__tests__", "eval"].includes(entry.name) ? [] : sourceFiles(path);
    return entry.name.endsWith(".js") && !entry.name.endsWith(".test.js") ? [path] : [];
  });
const found = (files, patterns) => {
  const out = new Set();
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const pattern of patterns) for (const match of text.matchAll(pattern)) if (HANGUL.test(match[1])) out.add(match[1]);
  }
  return [...out].sort();
};
const missing = (names, table) => names.filter((name) => !Object.prototype.hasOwnProperty.call(table, name));

describe("Alter 패널 대응표(serverWords.json)", () => {
  const toolFiles = [...sourceFiles(join(SRC, "alter/tools")), join(SRC, "alter/core/cardChoice.js")];

  test("도구가 확인 카드에 싣는 고정 항목 이름표가 대응표에 다 있다", () => {
    const labels = found(toolFiles, [
      // { label: "제목", value … } · { label: "일시", ...changed(…) } · { label: "수강생", before … }
      /\blabel:\s*"((?:[^"\\\n]|\\.)*)"\s*,\s*(?:value\b|before\b|\.\.\.)/g,
      // boardSettings의 row("보드 이름", …)
      /\brow\(\s*"((?:[^"\\\n]|\\.)*)"\s*,/g,
      // 보드 설정 토글 이름: ["newPost", "newPost", "새 게시글 알림"] · { key: "chat", label: "보드 채팅", on … }
      /\[\s*"[A-Za-z]+",\s*"[A-Za-z]+",\s*"((?:[^"\\\n]|\\.)*)"\s*\]/g,
      /\blabel:\s*"((?:[^"\\\n]|\\.)*)"\s*,\s*on\b/g,
    ]);
    expect(labels.length).toBeGreaterThan(50);
    expect(missing(labels, words.confirmLabel)).toEqual([]);
  });

  test("도구가 카드에 붙이는 고정 제목이 대응표나 도구 이름표에 있다", () => {
    const titles = found(
      toolFiles.filter((file) => /alter\/tools\/(defs|lib)\//.test(file)),
      // 링크 제목({ kind: "page", title … })은 카드 제목이 아니다
      [/(?<!kind:\s*"page",\s*)\btitle:\s*"((?:[^"\\\n]|\\.)*)"\s*,\s*(?:summary|fields|input)\b/g, /\btitle:\s*[A-Za-z]+\s*\?\s*"([^"\n]*)"\s*:/g, /\btitle:\s*[A-Za-z]+\s*\?\s*"[^"\n]*"\s*:\s*"([^"\n]*)"/g]
    );
    expect(titles.length).toBeGreaterThan(5);
    expect(missing(titles, words.confirmTitle)).toEqual([]);
  });

  test("서버가 보내는 고정 단계 글이 대응표에 다 있다", () => {
    const steps = found(
      [...sourceFiles(join(SRC, "alter")), ...sourceFiles(join(SRC, "services")), ...sourceFiles(join(SRC, "routes")), ...sourceFiles(join(SRC, "controllers"))],
      [/\(\s*"step",\s*\{\s*message:\s*"((?:[^"\\\n]|\\.)*)"\s*[,}]/g]
    );
    const nudges = found([join(SRC, "alter/agent/finalChecks.js")], [/\bstep:\s*"((?:[^"\\\n]|\\.)*)"/g, /\?\s*"([^"\n]*…)"\s*:/g, /:\s*"([^"\n]*…)"\s*,/g]);
    expect(steps.length).toBeGreaterThan(30);
    expect(missing([...steps, ...nudges], words.stepMessage)).toEqual([]);
  });

  test("대응표의 모든 항목에 ko·en 사전 글이 있고, ko 글은 서버 글과 같은 글자다", () => {
    const ko = dict("ko");
    const en = dict("en");
    const places = {
      confirmLabel: (d) => d.confirm.label,
      confirmTitle: (d) => d.confirm.title,
      stepMessage: (d) => d.stepLine.message,
      stepSummary: (d) => d.stepLine.summary,
      setupWord: (d) => d.setup.name,
    };
    for (const [group, at] of Object.entries(places)) {
      for (const [name, key] of Object.entries(words[group])) {
        expect([group, name, at(ko)[key]]).toEqual([group, name, name]);
        expect(typeof at(en)[key]).toBe("string");
        expect(HANGUL.test(at(en)[key])).toBe(false);
      }
      expect(Object.keys(at(ko)).sort()).toEqual(Object.values(words[group]).sort());
    }
  });
});
