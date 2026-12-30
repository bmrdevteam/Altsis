/** 스타일 갈아입히기: 글은 한 글자도 바뀌지 않고 스타일이 넣은 것만 바뀐다. */
import { looksOf, lookFor } from "components/samples/siteLooks";
import { moodsIn, moodsOf } from "components/samples/moods";
import { drawSample } from "components/samples/drawSample";
import { sampleContext } from "components/samples/sampleContext";
import { SAMPLES } from "components/samples/samples";
import { bareHead, dressSite, wearLook, wornLook } from "./siteLook";
import { cleanSite, newSite, siteWords } from "./sitePage";

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
const drawn = async (id: string, look: "indigo" | "night") =>
  (await drawSample(SAMPLES.find((one) => one.id === id)!, look, sampleContext("한빛학교", "2026-12-24"))).content as string;
/** 스타일이 넣은 그림을 뺀 본문 */
const bodyOf = (html: string) => {
  const { body } = parse(html);
  body.querySelectorAll("svg.art").forEach((art) => art.remove());
  return body.innerHTML.replace(/\s+/g, " ");
};

const SITE = SAMPLES.find((one) => one.mode === "site" && !one.app)!.id;

test.each(looksOf("page"))("홈페이지를 %s(으)로 갈아입혀도 글이 그대로이고 견본을 그린 것과 같다", async (id) => {
  const before = await drawn(SITE, "indigo");
  const after = dressSite(cleanSite(before), lookFor("page", id));
  expect(wornLook(after)).toEqual({ kind: "page", id });
  expect(bodyOf(after)).toBe(bodyOf(cleanSite(before)));
  expect(parse(after).querySelectorAll("svg.art")).toHaveLength(1);
  expect(parse(after).querySelectorAll("link[rel=stylesheet]")).toHaveLength(1);
  expect(wornLook(cleanSite(after))).toEqual({ kind: "page", id });
  expect(dressSite(after, lookFor("page", "indigo"))).toBe(dressSite(cleanSite(before), lookFor("page", "indigo")));
});

test.each(looksOf("app"))("웹앱을 %s(으)로 갈아입혀도 짜임과 스크립트가 남는다", async (id) => {
  const before = await drawn("app-quiz", "night");
  const after = dressSite(before, lookFor("app", id));
  const [base, script] = ["style:not([data-skin])", "script"].map((query) => [before, after].map((html) => parse(html).querySelector(query)?.textContent));
  expect(wornLook(after)).toEqual({ kind: "app", id });
  expect(bodyOf(after)).toBe(bodyOf(before));
  expect(base[1]).toBe(base[0]);
  expect(script[1]).toBe(script[0]);
});

test("기본 모양의 홈페이지는 그림을 얻고, 벗으면 처음과 똑같다", () => {
  const plain = newSite(siteWords());
  expect(wornLook(plain)).toEqual({ kind: "page", id: null });
  const doc = parse(plain.replace("<html", '<html style="--site: #be123c;"'));
  const first = doc.documentElement.outerHTML;
  const undress = wearLook(doc, lookFor("page", "forest"));
  expect(doc.querySelector(".cover > svg.art")).not.toBeNull();
  expect(doc.documentElement.getAttribute("style")).toBeNull();
  undress();
  expect(doc.documentElement.outerHTML.replace(/ data-look="[^"]*"/, "")).toBe(first);
});

test("사용자가 지운 첫머리 그림은 다시 생기지 않는다", async () => {
  const doc = parse(await drawn(SITE, "indigo"));
  doc.querySelector("svg.art")?.remove();
  expect(dressSite(doc.documentElement.outerHTML, lookFor("page", "chalk"))).not.toContain('class="art"');
});

test("남이 만든 HTML에는 스타일을 입히지 않고, 스타일만 다른 머리는 같은 머리로 본다", async () => {
  expect(wornLook("<html><head><style>body{color:red}</style></head><body></body></html>")).toBeNull();
  const before = await drawn(SITE, "indigo");
  const head = (html: string) => html.split("</head>")[0];
  expect(bareHead(head(dressSite(before, lookFor("page", "press"))))).toBe(bareHead(head(dressSite(before, lookFor("page", "indigo")))));
});

test("분위기마다 고를 것이 있고, 모든 스타일이 어느 분위기에는 든다", () => {
  (["page", "app"] as const).forEach((kind) => {
    moodsIn(looksOf(kind))
      .slice(0, 5)
      .forEach((mood) => expect(looksOf(kind).filter((id) => moodsOf(id).includes(mood)).length).toBeGreaterThan(1));
    looksOf(kind).forEach((id) => expect(moodsOf(id).length).toBeGreaterThan(0));
  });
});
