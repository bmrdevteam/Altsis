/** Alter의 홈페이지 초안: 읽는 구역과 고치는 구역이 같고, 적히지 않은 곳은 그대로 남는다. */
import { newSite, siteWords } from "components/sitePage/sitePage";
import { readSite, TSiteView } from "components/sitePage/readSite";
import { SITE_STYLES } from "./drawSample";
import type { TSiteStyleId } from "./render/site";
import { buttonTarget, drawSite } from "./render/site";
import { drawDraft, TSiteOp } from "./siteDraft";
import type { TSiteBlock, TSiteContent } from "./types";

const PHOTO = '<img src="data:image/png;base64,AAAA" alt="운동장">';
const SITE: TSiteContent = {
  name: "가을 축제", menu: [["안내", 2], ["차례", 1]], foot: "학생회\n교무실",
  blocks: [
    { kind: "hero", kicker: "2026", title: "가을 축제\n함께해요", text: "누구든 오세요.", go: "보기", more: "묻기" },
    { kind: "steps", kicker: "차례", title: "하루", items: [{ when: "13:00", title: "여는 마당", text: "강당" }] },
    { kind: "facts", kicker: "안내", title: "오시기 전에", rows: [["장소", "강당 & 운동장"]] },
    { kind: "story", kicker: "이야기", title: "준비", text: ["한 달 동안"], photo: "연습하는 모습" },
  ],
};
const page = drawSite(SITE, "riso").replace(/<div class="photo">.*?<\/div>/, `<div class="photo">${PHOTO}</div>`);
const viewOf = (html: string) => readSite(html, siteWords()).view as TSiteView;
const edited = (ops: TSiteOp[], look: TSiteStyleId | "" = "", html = page) => drawDraft(html, { title: "", look, ops })!;
const QUOTE: TSiteBlock = { kind: "quote", text: "즐거웠어요", by: "1학년" };

test("열린 홈페이지를 차례와 줄로 읽는다", () => {
  const view = viewOf(page);
  expect(view).toMatchObject({ look: "riso", name: "가을 축제", menu: ["안내", "차례"], foot: "학생회 교무실" });
  expect(view.sections.map(({ kind }) => kind)).toEqual(["hero", "steps", "facts", "story"]);
  expect(view.sections[0].lines).toEqual(["2026", "가을 축제", "함께해요", "누구든 오세요.", "보기", "묻기"]);
  expect(view.sections[2].lines).toEqual(["안내", "오시기 전에", "장소", "강당 & 운동장"]);
});

test("새 홈페이지는 빈 것으로, 남의 HTML은 고칠 수 없는 것으로 본다", () => {
  expect(readSite(newSite(siteWords()), siteWords())).toEqual({ view: null, foreign: false });
  expect(readSite("<html><head></head><body><section><p>글</p></section></body></html>", siteWords())).toEqual({ view: null, foreign: true });
});

test.each(SITE_STYLES)("새 초안을 %s(으)로 그린다", (id) => {
  const look = id as TSiteStyleId;
  const drawn = drawDraft(newSite(siteWords()), { title: "", look, site: SITE })!;
  expect(viewOf(drawn.html)).toMatchObject({ look, sections: [{ kind: "hero" }, { kind: "steps" }, { kind: "facts" }, { kind: "story" }] });
});

test("글자만 바꾸면 줄바꿈과 태그 사이의 글도 바뀌고 사진은 남는다", () => {
  const marked = page.replace("누구든 오세요.", "<b>누구든</b> 오세요.");
  const { html, count, missed } = edited(
    [{ op: "text", n: 1, from: "누구든 오세요", to: "<이웃>도 오세요" }, { op: "text", n: 3, from: "강당 &", to: "체육관 &" }, { op: "text", n: 2, from: "없는 말", to: "말" }],
    "", marked,
  );
  expect({ count, missed }).toEqual({ count: 2, missed: 1 });
  const { sections } = viewOf(html);
  expect(sections[0].lines).toContain("<이웃>도 오세요.");
  expect(sections[2].lines).toContain("체육관 & 운동장");
  expect(html).toContain(PHOTO);
});

test("넣고 빼고 옮겨도 번호는 고치기 전의 것이고, 뺀 구역은 메뉴에서도 빠진다", () => {
  const { html, count } = edited([
    { op: "remove", n: 2 },
    { op: "insert", after: 2, block: QUOTE, menu: "한마디" },
    { op: "insert", after: 2, block: { kind: "call", title: "오세요", text: "", go: "신청" } },
    { op: "move", n: 4, after: 1 },
    { op: "insert", after: 0, block: { ...QUOTE, by: "맨 앞" } },
    { op: "name", text: "겨울 축제" },
    { op: "foot", text: "행정실" },
  ]);
  const view = viewOf(html);
  expect(count).toBe(7);
  expect(view.sections.map(({ kind }) => kind)).toEqual(["quote", "hero", "story", "quote", "call", "facts"]);
  expect(view).toMatchObject({ name: "겨울 축제", foot: "행정실", menu: ["안내", "한마디"] });
  const doc = new DOMParser().parseFromString(html, "text/html");
  const ids = Array.from(doc.querySelectorAll("section"), ({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  doc.querySelectorAll("nav a").forEach((link) => expect(doc.querySelector(link.getAttribute("href")!)).not.toBeNull());
  expect(html).toContain(PHOTO);
});

test("구역을 새로 써도 메뉴가 그 구역을 가리키고, 스타일만 바꾸면 글이 그대로다", () => {
  const set = edited([{ op: "set", n: 3, block: { ...SITE.blocks[2], title: "바뀐 안내" } as TSiteBlock }]).html;
  expect(set).toMatch(/class="info" id="part-2"/);
  const dressed = viewOf(edited([], "chalk").html);
  expect(dressed).toEqual({ ...viewOf(page), look: "chalk" });
});

test("할 수 있는 일이 없으면 넣지 않는다", () => {
  expect(drawDraft(page, { title: "", look: "", ops: [{ op: "remove", n: 9 }] })).toBeNull();
  expect(drawDraft(page, { title: "", look: "", site: SITE })).toBeNull();
});

test("단추는 같은 낱말이 든 메뉴의 구역으로 가고, 없으면 맨 위다", () => {
  const labels = ["한눈에 보기", "우리 반 약속", "일정과 장소", "자주 묻는 질문", "우리 이야기"];
  const target = buttonTarget(labels.map((label, i) => [label, `#part-${i + 1}`]));
  expect(["설명회 일정 보기", "자주 묻는 질문", "우리 반 이야기", "신청하기"].map(target)).toEqual(["#part-3", "#part-4", "#part-5", "#"]);
});

const hrefs = (html: string) =>
  Object.fromEntries(Array.from(new DOMParser().parseFromString(html, "text/html").querySelectorAll(".buttons a"), (link) => [link.textContent, link.getAttribute("href")]));
const call = (go: string): TSiteBlock => ({ kind: "call", title: "함께해요", text: "", go });

test("나중에 더한 구역의 단추도 메뉴의 구역으로 가고, 갈 곳이 없던 단추는 새 구역으로 이어진다", () => {
  const { html } = edited([
    { op: "insert", after: 4, block: call("안내 보기") },
    { op: "insert", after: 4, block: { kind: "faq", kicker: "묻기", title: "자주 묻는 것", items: [{ q: "늦어도 되나요?", a: "네" }] }, menu: "묻기와 답" },
  ]);
  expect(hrefs(html)).toEqual({ "안내 보기": "#part-2", 보기: "#", 묻기: "#part-5" });
});

test("단추는 제 구역이나 빠진 구역으로 가지 않는다", () => {
  const added = edited([{ op: "insert", after: 4, block: call("신청하기"), menu: "신청" }]).html;
  expect(hrefs(added)["신청하기"]).toBe("#");
  const linked = edited([{ op: "insert", after: 4, block: call("안내 보기") }]).html;
  expect(hrefs(edited([{ op: "remove", n: 3 }], "", linked).html)["안내 보기"]).toBe("#");
});

test("구역을 새로 써도 선생님이 건 주소는 같은 일을 하는 단추에 남는다", () => {
  const FORM = "https://example.com/form";
  const start = edited([{ op: "insert", after: 4, block: call("신청하기") }]).html.replace('href="#">신청하기', `href="${FORM}">신청하기`);
  const redo = (go: string) => hrefs(edited([{ op: "set", n: 5, block: call(go) }], "", start).html)[go];
  expect(["신청하기", "지금 신청", "차례 보기", "문의"].map(redo)).toEqual([FORM, FORM, "#part-1", "#"]);
  expect(hrefs(edited([{ op: "name", text: "겨울 축제" }], "", start).html)["신청하기"]).toBe(FORM);
});
