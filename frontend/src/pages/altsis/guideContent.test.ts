/** 따라 하기와 기능 문서(documentation/)가 화면이 읽는 모양인지, 가리키는 화면·장면·강의가 모두 있는지 본다. */
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { SCENES } from "components/screenDemo/scenes";
import { unpackScreens } from "components/screenDemo/screens";
import { GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE } from "pages/guide/guideDocs.generated";
import { resolveGuideHref } from "pages/guide/guidePath";
import { readFeatures } from "./featureDoc";
import { groupsOf, lessonsFor, QUICK, readChapters, ROLES, seenBy } from "./lessonDoc";
import { NEWS } from "./news.generated";
import { newsIn } from "./newsList";

const readScreens = (name: string) => unpackScreens(JSON.parse(readFileSync(join(__dirname, "../../../altsis-site", name), "utf8")));
const screens = readScreens("screens.json");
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

test("장 안에서 강의는 여섯 개까지 묶이고, 같은 묶음은 이어져 있다", () => {
  chapters.forEach(({ lessons: own }) => {
    const groups = groupsOf(own);
    expect(new Set(groups.map(({ name }) => name)).size).toBe(groups.length);
    groups.forEach(({ name, lessons: list }) => {
      expect(name).toBeTruthy();
      expect(list.length).toBeLessThanOrEqual(6);
    });
  });
});

test.each(ROLES)("빠르게 시작하기(%s)의 강의가 모두 있고 그 사람이 보는 강의다", (role) => {
  const own = ids(lessons.filter(seenBy(role)));
  QUICK[role].forEach((id) => expect(own).toContain(id));
  expect(QUICK[role].length).toBeLessThanOrEqual(7);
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
  if (lesson.picture) ["", "en/"].forEach((locale) => expect(existsSync(join(__dirname, "../../../public", lesson.picture!.src.replace("/guide-images/", `/guide-images/${locale}`)))).toBe(true));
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

describe("영어판", () => {
  const HANGUL = /[ㄱ-ㅎ가-힣]/;
  const english = GUIDE_DOCS_BY_LOCALE.en;
  const pages = Object.keys(GUIDE_DOCS).filter((key) => /^(?:learn|features)\//.test(key));

  test.each(pages)("%s: 한국어판과 짜임이 같고 한글이 없다", (key) => {
    // 이름, 화면, 누를 곳, 링크는 그대로이고 글만 다르다
    const marks = (text: string) => Array.from(text.matchAll(/<!--\s*(?:\S+\s+(?=[a-z]+(?:-\d+)?:))?([^:]*?(?:via:[^ ]+)?)(?::\s[^>]*)?\s*-->|\]\(([^)]+)\)/g), ([, mark, link]) => mark ?? link.replace("/guide-images/en/", "/guide-images/"));
    expect(english[key]).toBeTruthy();
    expect(english[key]).not.toMatch(HANGUL);
    expect(marks(english[key])).toEqual(marks(GUIDE_DOCS[key]));
  });

  test("강의와 기능의 빈칸이 없고 이름표가 모두 읽힌다", () => {
    const own = { ...GUIDE_DOCS, ...english };
    const shape = ({ title, goal, check, who, training, steps, notes, play, still, picture, path, group }: ReturnType<typeof lessonsFor>[number]) => ({
      filled: Boolean(title && goal && check && group),
      who,
      training: training.replace(/\D+/g, "-"),
      steps: steps.length,
      notes: notes.length,
      path: path.length,
      play,
      still: still?.screen,
      picture: Boolean(picture?.caption),
    });
    expect(lessonsFor(readChapters(own), "all").map(shape)).toEqual(lessons.map(shape));
    const list = ({ id, who, path, does, notes, lessons: links }: (typeof features)[number]) => [id, Boolean(who), path.length, does.length, notes.length, links.length];
    expect(readFeatures(own).flatMap((group) => group.features).map(list)).toEqual(features.map(list));
  });

  test("시연 화면은 같은 이름과 같은 자리를 갖고 한글이 없다", () => {
    const own = readScreens("en/screens.json");
    expect(Object.keys(own)).toEqual(Object.keys(screens));
    Object.entries(own).forEach(([id, { w, h, l, r }]) => {
      expect([w, h, Object.keys(r).sort()]).toEqual([screens[id].w, screens[id].h, Object.keys(screens[id].r).sort()]);
      expect(JSON.stringify(l)).not.toMatch(HANGUL);
    });
  });

  test("새 소식은 영어 글이 있는 것만 글로, 나머지는 PR 번호로 보인다", () => {
    const small = { pull: 2, key: "alt" as const, title: "고침" };
    const big = { pull: 1, key: "alt" as const, title: "제목", text: "글", to: "" };
    const en = { title: "Title", text: "Text." };
    const days = [{ day: "2026-12-29", big: [{ ...big, en }, { ...big, pull: 3 }], small: [small] }];
    expect(newsIn("ko", days)).toBe(days);
    const [day] = newsIn("en", days);
    expect(day.big.map(({ title, text }) => [title, text])).toEqual([["Title", "Text."]]);
    expect(day.small.map(({ title }) => title)).toEqual(["#3", "#2"]);
    // 적어 둔 큰 소식은 모두 영어 글이 있다
    expect(NEWS.flatMap(({ big: own }) => own).filter((item) => !item.en).map(({ title }) => title)).toEqual([]);
  });
});
