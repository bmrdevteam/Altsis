/** 따라 하기와 기능 문서(documentation/)가 화면이 읽는 모양인지, 가리키는 화면·장면·강의가 모두 있는지 본다. */
import { readFileSync } from "fs";
import { join } from "path";
import { SCENES } from "components/screenDemo/scenes";
import { unpackScreens } from "components/screenDemo/screens";
import { GUIDE_DOCS } from "pages/guide/guideDocs.generated";
import { resolveGuideHref } from "pages/guide/guidePath";
import { readFeatures } from "./featureDoc";
import { lessonsFor, readChapters } from "./lessonDoc";
import { NEWS } from "./news.generated";

const screens = unpackScreens(JSON.parse(readFileSync(join(__dirname, "../../../altsis-site/screens.json"), "utf8")));
const chapters = readChapters(GUIDE_DOCS);
const lessons = lessonsFor(chapters, "all");
const features = readFeatures(GUIDE_DOCS).flatMap((group) => group.features);
const ids = (items: { id: string }[]) => items.map(({ id }) => id);

test("장마다 이름과 소개가 있고 강의의 이름은 겹치지 않는다", () => {
  chapters.forEach(({ title, intro, lessons: own }) => {
    expect(title && intro).toBeTruthy();
    expect(own.length).toBeGreaterThan(0);
  });
  expect(new Set(ids(lessons)).size).toBe(lessons.length);
});

test.each(lessons.map((lesson) => [lesson.id, lesson] as const))("강의 %s: 빈칸이 없고 화면의 누를 곳이 있다", (id, lesson) => {
  expect(id).toMatch(/^[a-z]+$/);
  [lesson.title, lesson.goal, lesson.check].forEach((text) => expect(text).toBeTruthy());
  expect(lesson.steps.length).toBeGreaterThan(1);
  expect(lesson.notes.length).toBeGreaterThan(0);
  lesson.play?.forEach(({ screen, press, via = [] }) => {
    [screen, ...via].forEach((name) => expect(Object.keys(screens)).toContain(name));
    if (press) expect(screens[screen].r).toHaveProperty([press]);
  });
  if (lesson.still) expect(Object.keys(screens)).toContain(lesson.still.screen);
  expect(ids(features)).toContain(lesson.feature?.id);
  expect(GUIDE_DOCS).toHaveProperty([resolveGuideHref(`learn/${lesson.chapter}.md`, lesson.doc?.path || "", new Set(Object.keys(GUIDE_DOCS)))]);
});

test.each(features.map((feature) => [feature.id, feature] as const))("기능 %s: 빈칸이 없고 장면과 강의가 있다", (_, feature) => {
  [feature.title, feature.intro, feature.who].forEach((text) => expect(text).toBeTruthy());
  expect(feature.does.length).toBeGreaterThan(0);
  if (feature.scene) expect(SCENES).toHaveProperty([feature.scene]);
  feature.lessons.forEach(({ id }) => expect(ids(lessons)).toContain(id));
});

test("장면은 있는 화면과 있는 자리만 쓴다", () => {
  Object.values(SCENES).forEach(({ shows, hand = [], boxes = [] }) => {
    shows.forEach(([, id, how = ""]) => {
      expect(Object.keys(screens)).toContain(id);
      if (how.startsWith(">")) expect(screens[id].r).toHaveProperty([how.slice(1)]);
    });
    hand.forEach(([, spot, , id]) => typeof spot === "string" && expect(screens[id || ""].r).toHaveProperty([spot]));
    boxes.forEach(([, , id, spot]) => expect(screens[id].r).toHaveProperty([spot]));
  });
});

test("새 소식이 가리키는 강의와 기능이 있다", () => {
  NEWS.flatMap(({ big }) => big).forEach(({ to }) => {
    const [page, id] = to.split("#");
    if (id) expect(ids(page === "learn" ? lessons : features)).toContain(id);
  });
});
