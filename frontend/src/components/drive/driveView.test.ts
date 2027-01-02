import { TDriveItem } from "types/drive";
import { iconOfExt, isVideo, opensHere } from "./driveKinds";
import {
  amountText,
  daysLeft,
  failureText,
  itemPath,
  momentText,
  placeText,
  readPlace,
  readPrefs,
  sizeText,
  storePrefs,
  whenText,
  writePlace,
} from "./driveView";

const NOW = new Date(2026, 11, 26, 15, 0);

test("있는 곳은 자리부터 폴더까지의 길로 적는다", () => {
  const path = [{ id: "a", name: "1반" }, { id: "b", name: "과제" }];
  expect(placeText({ space: "b1", spaceName: "과학", path })).toBe("과학 › 1반 › 과제");
  expect(placeText({ space: "me", spaceName: "", path: [] })).toBe("내 드라이브");
  expect(placeText({ space: "b1", spaceName: "과학" })).toBe("과학");
});

test("홈페이지 파일은 「만들기」 메뉴와 같은 그림이다", () => {
  expect(["html", "htm", "md", undefined].map(iconOfExt)).toEqual(["globe", "globe", undefined, undefined]);
});

test("영상은 크기를 가리지 않고 드라이브에서 연다", () => {
  const video = { kind: "file", ext: "mp4", size: 45 * 1024 * 1024 } as const;
  expect([isVideo(video), opensHere(video), iconOfExt("mp4")]).toEqual([true, true, "play"]);
  expect([isVideo({ ...video, ext: "zip" }), opensHere({ ...video, ext: "zip" })]).toEqual([false, false]);
});

describe("크기와 날짜", () => {
  it.each([
    [0, "0B"],
    [900, "900B"],
    [1536, "1.5KB"],
    [48 * 1024, "48KB"],
    [5 * 1024 ** 3, "5GB"],
  ])("%d바이트는 %s", (bytes, text) => expect(sizeText(bytes)).toBe(text));

  it.each([
    [new Date(2026, 11, 26, 10, 24), "오늘 10:24"],
    [new Date(2026, 11, 25, 23, 59), "어제"],
    [new Date(2026, 11, 20), "12월 20일"],
    [new Date(2025, 11, 20), "2025년 12월 20일"],
  ])("%s", (date, text) => expect(whenText(date.toISOString(), NOW)).toBe(text));

  it.each([
    [new Date(2026, 11, 26, 10, 24), "오늘 10:24"],
    [new Date(2026, 11, 25, 9, 5), "어제 09:05"],
    [new Date(2026, 11, 20, 14, 30), "12월 20일 14:30"],
  ])("버전은 지난 날에도 시각까지: %s", (date, text) => expect(momentText(date.toISOString(), NOW)).toBe(text));

  it("폴더는 든 수를, 수를 모르면 아무것도 적지 않는다", () => {
    const folder = { kind: "folder", count: 0 } as TDriveItem;
    expect(amountText(folder)).toBe("0개");
    expect(amountText({ ...folder, count: undefined })).toBe("");
  });

  it("남은 날은 올림하고 지난 것은 0이다", () => {
    expect(daysLeft(new Date(NOW.getTime() + 1000).toISOString(), NOW)).toBe(1);
    expect(daysLeft(new Date(NOW.getTime() - 1000).toISOString(), NOW)).toBe(0);
  });
});

describe("주소", () => {
  it("자리와 폴더를 담고, 다른 값은 그대로 두며, 없는 것은 지운다", () => {
    const search = writePlace("?x=1&item=old", { drive: "me", folder: "f1" });
    expect(readPlace(search)).toEqual({ drive: "me", folder: "f1", item: "", open: "", as: "" });
    expect(new URLSearchParams(search).get("x")).toBe("1");
    expect(writePlace("?drive=me&open=i1&as=edit", {})).toBe("");
    expect(readPlace("?open=i1&as=evil").as).toBe("");
  });
  it("링크는 자료 하나를 가리킨다", () => expect(itemPath("i1")).toBe("/boards?item=i1#materials"));
});

it("막힌 것이 있으면 몇 개인지와 처음 까닭을 적는다", () => {
  const ok = { id: "a", ok: true };
  const taken = { id: "b", ok: false, message: "DRIVE_NAME_TAKEN" };
  expect(failureText([ok])).toBe("");
  expect(failureText([taken])).toBe("같은 이름이 이미 있습니다.");
  expect(failureText([ok, taken])).toBe("2개 중 1개는 하지 못했습니다. 같은 이름이 이미 있습니다.");
});

it("보기 설정은 그 기기에 남고, 망가진 값은 처음 값으로 읽는다", () => {
  storePrefs({ sort: "name", order: "asc", view: "grid" });
  expect(readPrefs()).toEqual({ sort: "name", order: "asc", view: "grid" });
  localStorage.setItem("drivePrefs", '{"sort":"evil","order":1}');
  expect(readPrefs()).toEqual({ sort: "modified", order: "desc", view: "list" });
  localStorage.setItem("drivePrefs", "{");
  expect(readPrefs().sort).toBe("modified");
});
