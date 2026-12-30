/** 설정 카드의 줄: 형태, 바탕, 지침, 더 보기. 고른 것이 요청과 설정 기록에 실리는지 본다. */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import { useState } from "react";
import type { TAlterPageContext } from "contexts/alterContext";
import type { PrepKind } from "./draftUi";
import { PrepRows } from "./PrepSection";
import { isBlankPage } from "./shapes";
import SkillPrepDock, { type SkillPrepDockProps } from "./SkillPrepDock";
import useDeckPrep from "./useDeckPrep";
import useLookPrep from "./useLookPrep";
import useSetupPicks, { type TSetupPicks } from "./useSetupPicks";
import useSheetPrep from "./useSheetPrep";
import useSitePrep from "./useSitePrep";

jest.mock("axios");
jest.mock("hooks/usePictureAPI", () => ({ usePicturesEnabled: (when: boolean) => when }));
const get = axios.get as jest.Mock;

let picks: TSetupPicks;
const add = jest.fn();
const remove = jest.fn();
type Extra = Partial<SkillPrepDockProps>;

const Card = ({ kind, fresh = true, page = null, extra = {} }: { kind: PrepKind; fresh?: boolean; page?: TAlterPageContext | null; extra?: Extra }) => {
  const [mode, setMode] = useState<"create" | "refine">("create");
  picks = useSetupPicks({ prepKind: kind, page, season: "s1", fresh });
  const props = {
    prepKind: kind, pageContext: page, picks, expandedGuidelineId: null, setExpandedGuidelineId: () => undefined, skillSettingsLoading: false,
    files: { list: [], add, remove, disabled: false }, guides: { items: [], picked: [], toggle: () => undefined }, learning: { items: [], picked: [], toggle: () => undefined },
    deck: useDeckPrep(kind === "deck"), sheet: useSheetPrep(), siteLook: useSitePrep().look, docLook: useLookPrep(),
    docWriteMode: mode, setDocWriteMode: setMode, activityWriteMode: mode, setActivityWriteMode: setMode, formWriteMode: mode, setFormWriteMode: setMode,
    ...extra,
  } as unknown as SkillPrepDockProps;
  return <PrepRows><SkillPrepDock {...props} /></PrepRows>;
};

const row = (name: RegExp) => screen.getByRole("button", { name });
const rows = () => screen.getAllByRole("button", { expanded: false }).map((one) => one.textContent);
const open = async (kind: PrepKind, basis: object[] = [], more: Omit<Parameters<typeof Card>[0], "kind"> = {}) => {
  get.mockResolvedValue({ data: { basis } });
  render(<Card kind={kind} {...more} />);
  await waitFor(() => expect(get).toHaveBeenCalled());
  await act(async () => undefined);
};
beforeEach(() => jest.clearAllMocks());

test("발표: 형태와 바탕이 앞에 있고, 덜 바꾸는 것은 「더 보기」에 이름만 보인다", async () => {
  await open("deck", [{ id: "plan", name: "수업 계획", on: true, count: 1 }, { id: "past", name: "최근 활동", on: false, count: 4 }]);
  expect(rows()).toEqual(["형태요청에 맞게", "바탕수업 계획, 웹 그림", "지침없음", "더 보기디자인, 느낌, 스타일"]);
  fireEvent.click(row(/^형태/));
  fireEvent.click(screen.getByLabelText("학부모 총회"));
  fireEvent.click(row(/^바탕/));
  fireEvent.click(screen.getByLabelText("최근 활동 4"));
  fireEvent.click(screen.getByLabelText("수업 계획"));
  expect(picks.context).toEqual({ basis: ["past"], shape: "parents" });
  expect(picks.said).toEqual({ shape: "학부모 총회", must: [], basis: ["최근 활동"] });
});

test("발표: 느낌을 고르면 어울리는 스타일만 남고, 직접 쓸 수도 있다", async () => {
  await open("deck");
  fireEvent.click(row(/^더 보기/));
  const looks = () => within(screen.getByRole("group", { name: "스타일" })).getAllByRole("radio").length;
  expect(looks()).toBe(18);
  fireEvent.click(screen.getByLabelText("신비로운"));
  expect(looks()).toBeLessThan(6);
  fireEvent.click(screen.getByLabelText("밤하늘"));
  expect(row(/^더 보기/).textContent).toContain("느낌 신비로운, 스타일 밤하늘");
  fireEvent.click(screen.getByLabelText("직접 쓰기"));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "종이 오리기처럼" } });
  expect(row(/^더 보기/).textContent).toContain("느낌 종이 오리기처럼");
});

test("활동: 형태를 묶음으로 보이고, 꼭 넣을 것을 고른다", async () => {
  await open("activity");
  fireEvent.click(row(/^형태/));
  expect(screen.getAllByRole("group").map((one) => one.getAttribute("aria-label"))).toEqual(["배우기", "살피기", "받기"]);
  expect(screen.getAllByRole("radio")).toHaveLength(12);
  fireEvent.click(screen.getByLabelText("현장 조사"));
  fireEvent.click(row(/^더 보기/));
  fireEvent.click(screen.getByLabelText("위치"));
  fireEvent.click(screen.getByLabelText("서명"));
  expect(picks.shape?.id).toBe("fieldwork");
  expect(picks.context.mustHave).toEqual(["location", "signature"]);
  expect(picks.said.must).toEqual(["위치", "서명"]);
});

test("있는 것을 고칠 때는 형태와 새로 읽는 자료를 보이지 않는다", async () => {
  await open("site", [{ id: "posts", name: "보드 글", on: true, count: 3 }], { fresh: false });
  expect(rows()).toEqual(["바탕웹 그림", "지침없음", "더 보기스타일"]);
  expect(picks.context).toMatchObject({ basis: [], shape: "" });
});

test("양식: 열린 양식의 종류에 맞는 형태만 보인다", async () => {
  const page = { pageType: "form-editor", getForm: () => ({ formType: "syllabus" }) } as unknown as TAlterPageContext;
  get.mockResolvedValue({ data: {} });
  render(<Card kind="form" page={page} />);
  fireEvent.click(row(/^형태/));
  expect(screen.getAllByRole("radio").map((one) => one.closest("label")?.textContent)).toEqual(["요청에 맞게", "강의계획서"]);
  expect(get).not.toHaveBeenCalled();
});

test("붙인 파일이 바탕에 보이고, 여기서 더하고 뺀다", async () => {
  await open("document", [], { extra: { files: { list: [{ name: "수업 계획.pdf" }], add, remove, disabled: false } } });
  expect(row(/^바탕/).textContent).toBe("바탕수업 계획.pdf");
  fireEvent.click(row(/^바탕/));
  fireEvent.click(screen.getByRole("button", { name: "파일 추가" }));
  fireEvent.click(screen.getByRole("button", { name: "수업 계획.pdf 제거" }));
  expect(add).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledWith(0);
});

test("자료를 못 받으면 요청에 싣지 않아 서버가 전부터 읽던 것을 읽는다", async () => {
  get.mockRejectedValue(new Error("끊김"));
  render(<Card kind="document" />);
  await waitFor(() => expect(get).toHaveBeenCalled());
  expect(picks.context).toEqual({});
});

test("비어 있는 화면인지", () => {
  const page = (some: object) => some as unknown as TAlterPageContext;
  expect(isBlankPage("deck", null)).toBe(true);
  expect(isBlankPage("deck", page({ getDeckView: () => ({ pages: [] }) }))).toBe(false);
  expect(isBlankPage("sheet", page({ getSheetView: () => ({ rows: [{ n: 1, cells: ["", ""] }] }) }))).toBe(true);
  expect(isBlankPage("sheet", page({ getSheetView: () => ({ rows: [{ n: 1, cells: ["이름"] }] }) }))).toBe(false);
  expect(isBlankPage("site", page({ getSiteView: () => ({ view: null }) }))).toBe(true);
});
