/** 웹앱 견본: 문서를 그대로 열어 스크립트를 돌리고 눌러 본다. 표를 고치면 웹앱의 내용이 바뀌는지도 본다. */
import { sampleContext } from "./sampleContext";
import { SKIN_IDS, SKINS, TSkinId } from "./skins";
import { drawApp } from "./render/app";
import { PLAY_APPS } from "./contents/apps/play";
import { ROOM_APPS } from "./contents/apps/room";
import { RUN_APPS } from "./contents/apps/run";
import { STUDY_APPS } from "./contents/apps/study";
import type { TAppSample } from "./types";

const { JSDOM, VirtualConsole } = require("jsdom");

const APPS: TAppSample[] = [...RUN_APPS, ...PLAY_APPS, ...STUDY_APPS, ...ROOM_APPS];
const context = sampleContext("한빛학교", "2026-12-24");
const opened: { close: () => void }[] = [];
afterEach(() => opened.splice(0).forEach((page) => page.close()));

/** 웹앱을 연다. edit는 편집 화면에서 표를 고친 것과 같다 */
const run = (id: string, { skin = "indigo", edit }: { skin?: TSkinId; edit?: (doc: Document) => void } = {}) => {
  const app = APPS.find((one) => one.id === id) as TAppSample;
  let html = drawApp(app.make(context), SKINS[skin]);
  if (edit) {
    const still = new JSDOM(html);
    edit(still.window.document);
    html = still.serialize();
  }
  const errors: string[] = [];
  const console = new VirtualConsole();
  console.on("jsdomError", (error: Error) => /Could not parse CSS/.test(error.message) || errors.push(error.message));
  const { window } = new JSDOM(html, {
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole: console,
    beforeParse: (page: any) => {
      page.matchMedia = () => ({ matches: true });
      page.Element.prototype.scrollTo = () => {};
    },
  });
  opened.push(window);
  const doc: Document = window.document;
  const all = (query: string) => Array.from(doc.querySelectorAll<HTMLElement>(query));
  const text = (query: string) => all(query)[0]?.textContent ?? "";
  const press = (query: string, at = 0) => all(query)[at].click();
  return { doc, errors, all, text, press };
};

test.each(APPS.flatMap(({ id }) => SKIN_IDS.map((skin) => [id, skin] as const)))("%s · %s: 오류 없이 열리고 표는 숨는다", (id, skin) => {
  const { doc, errors, all, text } = run(id, { skin });
  expect(errors).toEqual([]);
  expect(doc.body.classList.contains("on")).toBe(true);
  expect(text("main").trim().length).toBeGreaterThan(10);
  const ids = all("[id]").map((one) => one.id);
  expect(new Set(ids).size).toBe(ids.length);
  // 이름 없는 단추가 없다
  expect(all("main button, header button").filter((one) => !one.textContent?.trim() && !one.getAttribute("aria-label"))).toEqual([]);
});

test("퀴즈: 표의 줄을 고치고 복제하면 문제가 바뀌고, 다 풀면 틀린 문제를 다시 보인다", () => {
  const { all, text, press } = run("app-quiz", {
    edit: (doc) => {
      const row = doc.querySelector("#data-quiz tbody tr") as HTMLTableRowElement;
      row.cells[0].innerHTML = "<strong>새 문제</strong>";
      row.after(row.cloneNode(true));
    },
  });
  expect([text("#question"), text("#no")]).toEqual(["새 문제", "1 / 6"]);
  const answers = ["광합성", "광합성", "증발", "태평양", "진공"];
  answers.forEach((answer) => {
    all(".pick").find((one) => one.textContent === answer)?.click();
    expect(text("#why")).toContain("맞았어요");
    press("#next");
  });
  all(".pick").find((one) => one.textContent === "토성")?.click();
  press("#next");
  expect(text("#score")).toBe("6문제 가운데 5개 맞혔어요");
  expect(text("#review")).toContain("목성");
});

test("빙고: 한 줄을 누르면 빙고이고, 부르는 낱말은 판에 있다", () => {
  const { all, text, press } = run("app-bingo");
  press('[data-size="3"]');
  const board = all(".cell").map((one) => one.textContent);
  [0, 1].forEach((at) => press(".cell", at));
  expect(text("#lines")).toBe("");
  press(".cell", 2);
  expect(text("#lines")).toBe("1줄 빙고!");
  for (let i = 0; i < 18; i += 1) press("#call");
  expect(all("#said li").map((one) => one.textContent).sort()).toEqual(board.sort());
});

test("퀴즈판: 답을 본 뒤 고른 모둠에만 점수가 가고 그 칸은 닫힌다", () => {
  const { all, text, press } = run("app-board");
  press(".cell", 2);
  expect(text("#answer")).toBe("");
  press("#give button");
  expect(text("#answer")).toBe("사이");
  press("#give button", 1);
  expect(all(".team strong").map((one) => one.textContent)).toEqual(["0", "300", "0", "0"]);
  expect((all(".cell")[2] as HTMLButtonElement).disabled).toBe(true);
});

test("이름을 섞고 옮겨도 빠지거나 겹치는 사람이 없고, 붙잡은 자리는 그대로다", () => {
  const names = Array.from({ length: 20 }, (_, i) => `학생 ${i + 1}`).sort();
  const teams = run("app-teams");
  teams.press("#role");
  teams.press("#mix");
  teams.press(".who");
  teams.press(".desk", 3);
  expect(teams.all(".who").map((one) => one.textContent).sort()).toEqual(names);
  expect(teams.all(".desk h2 small").map((one) => one.textContent)).toEqual(["3명", "4명", "4명", "5명", "4명"]);
  const seats = run("app-seats");
  seats.press(".seat", 2);
  seats.press("#lock");
  for (let i = 0; i < 5; i += 1) seats.press("#mix");
  expect(seats.all(".seat")[2].textContent).toBe("학생 3");
  expect(seats.all(".seat").map((one) => one.textContent).sort()).toEqual(names);
});

test("점수판은 목표에 닿으면 별이 붙고 되돌릴 수 있다", () => {
  const { all, text, press } = run("app-score");
  for (let i = 0; i < 4; i += 1) press(".team:first-child .give button", 2);
  expect([text(".pole strong"), all(".pole span")[0].hidden, all(".pole span")[1].hidden]).toEqual(["20", false, true]);
  press("#undo");
  expect([text(".pole strong"), all(".pole span")[0].hidden]).toEqual(["15", true]);
});

test("갈림길 이야기: 모든 장면에 갈 수 있고 없는 곳으로 가는 길이 없다", () => {
  const { all } = run("app-story");
  const pages = new Map(all("#data-story tbody tr").map((row) => Array.from((row as HTMLTableRowElement).cells, (cell) => cell.textContent as string)).map((row) => [row[0], [row[4], row[6]].filter(Boolean)]));
  const seen = new Set<string>();
  const visit = (no: string) => {
    expect(pages.has(no)).toBe(true);
    if (seen.has(no)) return;
    seen.add(no);
    pages.get(no)?.forEach(visit);
  };
  visit("1");
  expect(seen.size).toBe(pages.size);
});

test("낱말 카드: 다시 볼 것만 다음 바퀴에 나온다", () => {
  const { text, press } = run("app-cards");
  for (let i = 0; i < 10; i += 1) press(i < 3 ? "#no" : "#yes");
  expect(text("#card")).toContain("남은 3장");
  press("#card");
  expect(text("#left")).toBe("남은 카드 3장");
});
