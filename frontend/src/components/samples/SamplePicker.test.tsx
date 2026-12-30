/** 견본 고르기 창: 내용과 스타일을 따로 고르고, 고른 둘로 새 문서를 시작한다. 사전에 이름이 다 있는지도 본다. */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import i18n from "i18n";
import SamplePicker from "./SamplePicker";
import { DECK_LOOK_IDS, deckHintKey } from "./deckLooks";
import { SAMPLES } from "./samples";
import { SKIN_IDS } from "./skins";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mockFail = false;
jest.mock("components/markdown/MarkdownWysiwygView", () => ({ __esModule: true, default: ({ content }: any) => <p>{content}</p> }));
jest.mock("components/editorModes/SourceView", () => ({ __esModule: true, default: ({ content }: any) => <p>{content}</p> }));
jest.mock("./SitePreview", () => ({ __esModule: true, default: ({ html }: any) => <p>{html}</p> }));
jest.mock("hooks/useAPIv2", () => ({ ALERT_ERROR: () => {} }));
jest.mock("./drawSample", () => ({
  stylesOf: jest.requireActual("./drawSample").stylesOf,
  drawSample: async (sample: any, look: any, context: any) => {
    if (mockFail) throw new Error("x");
    return { mode: sample.mode, title: sample.id, content: `${sample.id}/${look}/${context.school}` };
  },
  sampleStart: async (drawn: any) => ({ importedTitle: drawn.title, importedMarkdown: drawn.content }),
}));

let root: Root;
let host: HTMLElement;
const onStart = jest.fn();
const open = () =>
  act(async () => {
    root.render(<SamplePicker school="한빛학교" onStart={onStart} onClose={() => {}} />);
  });
const button = (name: string) => Array.from(document.querySelectorAll<HTMLElement>("button, [role=button]")).find((one) => one.textContent?.startsWith(name)) as HTMLElement;
const press = (name: string) => act(async () => button(name).click());
const preview = () => document.querySelector("[role=region]")?.textContent;

beforeEach(() => {
  mockFail = false;
  onStart.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

test("스타일을 바꿔도 내용이 그대로이고, 내용을 바꿔도 스타일이 그대로다", async () => {
  await open();
  expect(preview()).toBe("letter-trip/indigo/한빛학교");
  await press("단청");
  expect(preview()).toBe("letter-trip/dancheong/한빛학교");
  await press("회의록");
  expect(preview()).toBe("paper-minutes/dancheong/한빛학교");
  await press("발표");
  expect(preview()).toBe("deck-parents/dancheong/한빛학교");
  await press("이 샘플로 시작");
  expect(onStart).toHaveBeenCalledWith({ importedTitle: "deck-parents", importedMarkdown: "deck-parents/dancheong/한빛학교" });
});

test("웹앱은 따로 모아 보이고, 웹앱에만 있는 스타일은 다른 종류로 가면 첫 스타일이 된다", async () => {
  await open();
  await press("웹앱");
  await press("젤리");
  expect(preview()).toBe("app-timer/jelly/한빛학교");
  await press("홈페이지");
  expect(preview()).toBe("site-school/indigo/한빛학교");
  expect(button("젤리")).toBeUndefined();
});

test("발표에만 있는 스타일은 발표를 고를 때만 보인다", async () => {
  await open();
  expect(button("칠판")).toBeUndefined();
  await press("발표");
  await press("칠판");
  expect(preview()).toBe("deck-parents/chalk/한빛학교");
  await press("시트");
  expect(preview()).toBe("sheet-scores/indigo/한빛학교");
});

test("그리지 못하면 알리고 시작을 막는다", async () => {
  mockFail = true;
  await open();
  expect(document.querySelector("[role=alert]")).not.toBeNull();
  expect(button("이 샘플로 시작").getAttribute("aria-disabled")).toBe("true");
});

test("시작하는 동안 다시 누르지 못하고, 실패하면 창이 남아 다시 누를 수 있다", async () => {
  let fail = (_: Error) => {};
  onStart.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
  await open();
  await press("이 샘플로 시작");
  expect(button("이 샘플로 시작").getAttribute("aria-disabled")).toBe("true");
  await act(async () => fail(new Error("x")));
  expect(button("이 샘플로 시작").getAttribute("aria-disabled")).not.toBe("true");
});

test("모든 견본과 스타일의 이름·설명이 두 사전에 있다", () => {
  const keys = [...SAMPLES.flatMap(({ id, group }) => [`name.${id}`, `hint.${id}`, `group.${group}`]), "mode.app", ...SKIN_IDS.flatMap((id) => [`look.${id}`, `lookHint.${id}`]), ...DECK_LOOK_IDS.flatMap((id) => [`look.${id}`, deckHintKey(id).slice("sample.".length)])];
  for (const lng of ["ko", "en"]) expect(keys.filter((key) => !i18n.exists(`boards:sample.${key}`, { lng, fallbackLng: [] }))).toEqual([]);
  expect(new Set(SAMPLES.map(({ id }) => id)).size).toBe(SAMPLES.length);
});
