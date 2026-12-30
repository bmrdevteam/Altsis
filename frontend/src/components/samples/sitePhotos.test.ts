/** 홈페이지 초안의 사진: 우리 서버에서 받아 문서에 담고, 받지 못하면 사진 자리로 두고, 있던 사진은 이어 놓는다. */
import { cleanSite, newSite, siteWords } from "components/sitePage/sitePage";
import siteAlter from "components/sitePage/siteAlter";
import { SITE_STYLES } from "./drawSample";
import { drawSite, TSiteStyleId } from "./render/site";
import { drawDraft, TSiteOp } from "./siteDraft";
import { draftPhotos } from "./sitePhotos";
import type { TSiteBlock, TSiteContent } from "./types";

const STORY: TSiteBlock = { kind: "story", kicker: "숲", title: "숲에서", text: ["걸었습니다."], photo: "숲길", find: '숲 "나무"', picture: "11" };
const GALLERY: TSiteBlock = { kind: "gallery", kicker: "체험", title: "손으로", items: [{ title: "숟가락", text: "30분", find: "숟가락", picture: "22" }, { title: "헌책", text: "" }] };
const SITE: TSiteContent = { name: "숲", menu: [], foot: "", blocks: [{ kind: "hero", kicker: "", title: "숲", text: "" }, STORY, GALLERY] };
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).buffer;
const load = jest.fn();
beforeEach(() => load.mockReset().mockImplementation(async () => JPEG));

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
const photosOf = (html: string) => Array.from(parse(html).querySelectorAll(".photo"), (one) => (one.tagName === "IMG" ? one.getAttribute("src") : one.textContent));
const alone = (block: TSiteBlock) => (block.kind === "story" ? { ...block, picture: undefined } : block.kind === "gallery" ? { ...block, items: block.items.map((item) => ({ ...item, picture: undefined })) } : block);

test("찾은 그림을 문서에 담는다. 밖의 주소는 남지 않고, 나머지는 사진 자리다", async () => {
  const photos = await draftPhotos({ title: "", look: "ink", site: SITE }, load);
  expect(load.mock.calls.map(([id]) => id).sort()).toEqual(["11", "22"]);
  const { html } = drawDraft(newSite(siteWords()), { title: "", look: "ink", site: SITE }, photos)!;
  const shown = photosOf(html);
  expect(shown).toEqual([expect.stringMatching(/^data:image\/jpeg;base64,/), expect.stringMatching(/^data:image\/jpeg;base64,/), "사진"]);
  expect(html).not.toContain("pixabay");
  expect(parse(html).querySelector("img.photo")!.getAttribute("alt")).toBe('숲 "나무"');
  // 고치는 칸과 읽는 칸이 거르는 문서에도 그대로 있다
  expect(photosOf(cleanSite(html))).toEqual(shown);
});

test("받지 못한 그림의 자리는 설명이 적힌 사진 자리로 남는다", async () => {
  const error = jest.spyOn(console, "error").mockImplementation(() => {});
  load.mockImplementation(async (id) => {
    if (id === "11") throw new Error("404");
    return JPEG;
  });
  const photos = await draftPhotos({ title: "", look: "ink", site: SITE }, load);
  expect(photosOf(drawSite(SITE, "ink", photos))).toEqual(["숲길", expect.stringMatching(/^data:/), "사진"]);
  expect(error).toHaveBeenCalledTimes(1);
  error.mockRestore();
});

test.each(SITE_STYLES)("그림이 없는 초안은 %s에서 전과 같은 문서다", (id) => {
  const plain = { ...SITE, blocks: SITE.blocks.map(alone) } as TSiteContent;
  expect(drawSite(SITE, id as TSiteStyleId)).toBe(drawSite(plain, id as TSiteStyleId));
  expect(photosOf(drawSite(SITE, id as TSiteStyleId))).toEqual(["숲길", "사진", "사진"]);
});

const MINE = "data:image/png;base64,MINE";
/** 선생님이 이야기와 「헌책」에 제 사진을 넣은 홈페이지. 넣은 사진은 자리(div)를 대신한다(siteEngine.ts setImage). */
const own = () => {
  const doc = parse(drawSite({ ...SITE, blocks: SITE.blocks.map(alone) } as TSiteContent, "ink"));
  const [story, , book] = Array.from(doc.querySelectorAll(".photo"));
  [story, book].forEach((spot, at) => (spot.outerHTML = `<img src="${MINE}${at}" alt="">`));
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
};
const edited = async (ops: TSiteOp[]) => {
  const draft = { title: "", look: "" as const, ops };
  return parse(drawDraft(own(), draft, await draftPhotos(draft, load))!.html);
};
const sources = (doc: Document, selector: string) => Array.from(doc.querySelectorAll(selector), (slot) => slot.querySelector("img")?.getAttribute("src") ?? null);

test("구역을 새로 써도 선생님이 넣은 사진은 남는다", async () => {
  const doc = await edited([{ op: "set", n: 2, block: { ...alone(STORY), title: "바뀐 제목" } as TSiteBlock }]);
  expect(doc.querySelector(".story h2")!.textContent).toBe("바뀐 제목");
  expect(sources(doc, ".story")).toEqual([`${MINE}0`]);
  expect(sources(doc, ".gallery > div")).toEqual([null, `${MINE}1`]);
});

test("사진 구역의 차례나 수가 달라져도 사진이 제 이름을 따라간다", async () => {
  const items = [{ title: "헌책", text: "한 권" }, { title: "새 부스", text: "" }, { title: "숟가락", text: "" }];
  const doc = await edited([{ op: "set", n: 3, block: { ...GALLERY, items } }]);
  expect(sources(doc, ".gallery > div")).toEqual([`${MINE}1`, null, null]);
});

test("사진을 바꿔 달라는 초안이면 그 자리만 바뀐다", async () => {
  const doc = await edited([{ op: "set", n: 2, block: STORY }]);
  expect(sources(doc, ".story")).toEqual([expect.stringMatching(/^data:image\/jpeg;base64,/)]);
  expect(sources(doc, ".gallery > div")).toEqual([null, `${MINE}1`]);
});

test("화면의 길: 번호로 우리 서버에서 받아 열린 홈페이지에 넣는다", async () => {
  const rewrite = jest.fn((_html: string) => () => true);
  const site = siteAlter(() => ({ html: () => newSite(siteWords()), rewrite }), load);
  expect(await site.applySiteDraft({ title: "숲", look: "ink", site: SITE })).toMatchObject({ count: 3, missed: 0 });
  expect(photosOf(rewrite.mock.calls[0][0])).toEqual([expect.stringMatching(/^data:/), expect.stringMatching(/^data:/), "사진"]);
});
