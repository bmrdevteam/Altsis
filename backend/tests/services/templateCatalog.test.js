/** 소개 페이지의 「템플릿」: 기본 템플릿이 모두 한 갈래에 있고, 저장소 밖의 것은 나가지 않는다. */
const mockStored = jest.fn();
jest.mock("../../src/models/index.js", () => ({ Template: { find: (query) => ({ select: () => ({ lean: () => mockStored(query) }) }) } }));
jest.mock("../../src/services/templates.js", () => ({}));

import fs from "fs";
import { CATALOG_CHAPTERS } from "../../src/constants/templateCatalog.js";
import { catalog } from "../../src/controllers/templateCatalog.js";
import { catalogChapters, templateCatalog } from "../../src/services/templateCatalog.js";
import { TEMPLATE_SEED_DIR } from "../../src/services/templateSeeds.js";

beforeEach(() => mockStored.mockReset().mockResolvedValue([]));

const seedKeys = fs.readdirSync(TEMPLATE_SEED_DIR).map((name) => name.replace(".json", ""));
const placed = ({ chapters }) => chapters.flatMap(({ boards, items }) => [...boards, ...items]);

test("저장소의 기본 템플릿이 두 언어를 합쳐 빠짐없이 한 번씩만 놓인다", async () => {
  const shown = [...placed(await templateCatalog("ko")), ...placed(await templateCatalog("en"))];
  expect([...shown].sort()).toEqual([...seedKeys].sort());
  const written = CATALOG_CHAPTERS.flatMap(({ boards, items }) => [...boards, ...items]);
  expect(written.filter((key) => !seedKeys.includes(key))).toEqual([]);
});

test("영어 카탈로그에는 영어 템플릿만 있다", async () => {
  const { templates } = await templateCatalog("en");
  expect(templates.length).toBeGreaterThan(10);
  expect(templates.filter(({ locale, title, description }) => locale !== "en" || /[가-힣]/.test(title + description))).toEqual([]);
});

test("보드마다 안에 든 활동을 차례대로 가리킨다", async () => {
  const { templates } = await templateCatalog("ko");
  const board = templates.find(({ key }) => key === "boards-budget");
  expect(board.inside).toEqual(["activity-budget-request", "activity-quotes", "activity-purchase", "activity-settlement"]);
});

test("여러 보드에 든 활동은 담긴 것이 적은 보드의 갈래로 가고, 문서가 나오는 활동이 먼저다", () => {
  const activity = (key, output) => ({ key, kind: "boardActivity", title: key, payload: { output } });
  const board = (key, titles) => ({ key, kind: "board", title: key, payload: { activities: titles.map((title) => ({ title })) } });
  const chapters = catalogChapters([activity("plain"), activity("shared", { content: "x" }), activity("other"), board("boards-staff", ["plain", "shared", "other"]), board("boards-safety", ["other", "shared"])]);
  expect(chapters).toEqual([
    { key: "office", boards: ["boards-staff"], items: ["plain"] },
    { key: "safety", boards: ["boards-safety"], items: ["shared", "other"] },
  ]);
});

test("「전체」에 같은 이름으로 들어 있는 것에만 번호가 붙고, 그 본문은 나가지 않는다", async () => {
  mockStored.mockResolvedValue([
    { _id: "t1", kind: "boardActivity", locale: "ko", title: "결석 신고서", payload: { secret: "학교가 고친 글" } },
    { _id: "t2", kind: "boardActivity", locale: "ko", title: "학교가 만든 것" },
    { _id: "t3", kind: "boardActivity", locale: "en", title: "상장" },
  ]);
  const shown = await templateCatalog("ko");
  expect(shown.templates.filter(({ _id }) => _id).map(({ _id, title }) => [_id, title])).toEqual([["t1", "결석 신고서"]]);
  expect(JSON.stringify(shown)).not.toMatch(/학교가 (고친|만든)/);
  expect(mockStored.mock.calls[0][0].scope).toBe("global");
});

test("모르는 언어로 물으면 한국어로 답한다", async () => {
  const res = { status: jest.fn().mockReturnThis(), send: jest.fn().mockReturnThis() };
  await catalog({ query: { locale: { $ne: 1 } } }, res);
  expect(res.status).toHaveBeenCalledWith(200);
  expect(res.send.mock.calls[0][0].templates.every(({ locale }) => locale === "ko")).toBe(true);
});
