/** 첫 페이지와 도입 문서(altsis-site/): 모양이 빠진 것, 없는 장면, 열리지 않는 링크, 빈칸이 없는지 본다. */
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { SCENES } from "components/screenDemo/scenes";
import { GUIDE_DOCS } from "pages/guide/guideDocs.generated";
import { innerHref } from "./altsisPath";
import { readFeatures } from "./featureDoc";
import { lessonsFor, readChapters } from "./lessonDoc";

const SITE = join(__dirname, "../../../altsis-site");
const read = (name: string) => readFileSync(join(SITE, name), "utf8");
const css = read("page.css");
const lessons = lessonsFor(readChapters(GUIDE_DOCS), "all").map(({ id }) => id);
const features = readFeatures(GUIDE_DOCS).flatMap((group) => group.features.map(({ id }) => id));
const all = (html: string, attribute: string) => Array.from(html.matchAll(new RegExp(`\\s${attribute}="([^"]*)"`, "g")), ([, value]) => value);

test.each(["home.html", "start.html"])("%s", (name) => {
  const html = read(name);
  const classes = new Set(all(html, "class").flatMap((value) => value.split(" ")));
  expect(Array.from(classes).filter((one) => !new RegExp(`\\.${one}(?![\\w-])`).test(css))).toEqual([]);
  [...all(html, "data-scene"), ...all(html, "data-phone")].forEach((scene) => expect(Object.keys(SCENES)).toContain(scene));
  all(html, "src").forEach((src) => expect(existsSync(join(SITE, src))).toBe(true));
  all(html, "href").forEach((href) => {
    if (href.startsWith("#")) return expect(all(html, "id")).toContain(href.slice(1));
    if (href.startsWith("https://")) return expect(href).toMatch(/^https:\/\/github\.com\/bmrdevteam\/altsis/);
    expect(innerHref("/guide", href)).not.toBeNull();
    const [page, id] = href.split("#");
    if (id) expect(page.endsWith("learn") ? lessons : features).toContain(id);
  });
  expect(html).not.toMatch(/\[[^\]]*입력[^\]]*\]/);
});
