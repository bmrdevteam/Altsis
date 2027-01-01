/** 첫 페이지와 도입 문서(altsis-site/): 모양이 빠진 것, 없는 장면, 열리지 않는 링크, 빈칸이 없는지 본다. */
import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { SCENES } from "components/screenDemo/scenes";
import { GUIDE_DOCS } from "pages/guide/guideDocs.generated";
import { innerHref } from "./altsisPath";
import { readFeatures } from "./featureDoc";
import { guideBookName } from "./guideBooks";
import { lessonsFor, readChapters } from "./lessonDoc";

const SITE = join(__dirname, "../../../altsis-site");
const read = (name: string) => readFileSync(join(SITE, name), "utf8");
const css = read("page.css");
const lessons = lessonsFor(readChapters(GUIDE_DOCS), "all").map(({ id }) => id);
const features = readFeatures(GUIDE_DOCS).flatMap((group) => group.features.map(({ id }) => id));
const all = (html: string, attribute: string) => Array.from(html.matchAll(new RegExp(`\\s${attribute}="([^"]*)"`, "g")), ([, value]) => value);

test.each(["home.html", "start.html", "en/home.html", "en/start.html"])("%s", (name) => {
  const html = read(name);
  const classes = new Set(all(html, "class").flatMap((value) => value.split(" ")));
  expect(Array.from(classes).filter((one) => !new RegExp(`\\.${one}(?![\\w-])`).test(css))).toEqual([]);
  [...all(html, "data-scene"), ...all(html, "data-phone")].forEach((scene) => expect(Object.keys(SCENES)).toContain(scene));
  all(html, "src").forEach((src) => expect(existsSync(join(SITE, dirname(name), src))).toBe(true));
  all(html, "href").forEach((href) => {
    if (href.startsWith("#")) return expect(all(html, "id")).toContain(href.slice(1));
    if (href.startsWith("/guide-books/")) return expect(guideBookName(href)).not.toBe("");
    if (href.startsWith("mailto:")) return expect(html).toContain(`>${href.slice(7)}</a>`); // 메일 앱이 없어도 주소가 보인다
    if (href.startsWith("https://")) return expect(href).toMatch(/^https:\/\/github\.com\/bmrdevteam\/altsis/);
    expect(innerHref("/guide", href)).not.toBeNull();
    const [page, id] = href.split("#");
    if (id) expect(page.endsWith("learn") ? lessons : features).toContain(id);
  });
  expect(html).not.toMatch(/\[[^\]]*입력[^\]]*\]/);
});

/** 굵은 글씨가 괄호로 끝나고 조사가 붙으면 마크다운이 별표를 그대로 보인다: **크기(100%)**를 → **크기**(100%)를 */
test("안내 문서에 별표가 그대로 보이는 굵은 글씨가 없다", () => {
  const broken = Object.entries(GUIDE_DOCS).flatMap(([key, text]) => Array.from(String(text).matchAll(/\*\*[^*\n]*[)\]」”"%]\*\*[가-힣]/g), ([found]) => `${key}: ${found}`));
  expect(broken).toEqual([]);
});

test("첫 페이지의 색이 앱의 Altsis 페이지와 같다", () => {
  const colors = (text: string) => Object.fromEntries(Array.from(text.matchAll(/--([\w-]+): (#\w+);/g), ([, name, value]) => [name, value]));
  const shared = colors(readFileSync(join(__dirname, "../../style/_altsisColors.scss"), "utf8").split("@mixin dark")[0]);
  expect(Object.keys(shared).length).toBeGreaterThan(8);
  expect(colors(css.slice(0, css.indexOf("}")))).toMatchObject(shared);
});

/** 글만 빼고 남긴 뼈대: 표시, 장면, 링크, 알림이 뜨는 시각. 한국어로만 나온 책자(<!--ko-->)는 견주지 않는다 */
const bones = (html: string) =>
  Array.from(html.replace(/<!--ko-->[\s\S]*?<!--\/ko-->/g, "").replace(/-en\.pdf/g, ".pdf").matchAll(/<[^>]+>/g), ([tag]) =>
    tag.replace(/\s(?:aria-label|alt|data-caption|data-play|data-pause)="[^"]*"/g, "").replace(/data-say="([^"]*)"/, (_, say) => `data-say="${say.match(/(?:^|; )[\d.]+/g)}"`),
  );
test.each(["home.html", "start.html"])("영어판 %s: 한국어판과 뼈대가 같고 한글이 없다", (name) => {
  const english = read(`en/${name}`);
  expect(english).not.toMatch(/[ㄱ-ㅎ가-힣]/);
  expect(bones(english)).toEqual(bones(read(name)));
});
