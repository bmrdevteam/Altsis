import { setStorageAccount } from "utils/accountStorage";
import { clearRecentSearches, getRecentSearches, saveRecentSearch } from "./recentSearches";
import { CommandItem } from "./types";

const person = (label: string): CommandItem => ({
  id: `user-${label}`,
  category: "user",
  label,
  description: `${label}-id`,
  icon: "user",
  action: () => {},
});
const labels = () => getRecentSearches().map((r) => r.label);

describe("최근 검색", () => {
  beforeEach(() => {
    localStorage.clear();
    setStorageAccount("teacher");
  });
  afterEach(() => setStorageAccount(null));

  test("다른 계정에는 보이지 않고, 다시 로그인하면 이어진다", () => {
    saveRecentSearch(person("김별"));
    setStorageAccount(null);
    expect(labels()).toEqual([]);
    setStorageAccount("student");
    expect(labels()).toEqual([]);
    saveRecentSearch(person("도서관"));
    clearRecentSearches();
    setStorageAccount("teacher");
    expect(labels()).toEqual(["김별"]);
  });

  test("다시 찾으면 맨 앞으로 오고 다섯 개까지만 남는다", () => {
    for (const label of ["a", "b", "c", "d", "e", "f", "c"]) saveRecentSearch(person(label));
    expect(labels()).toEqual(["c", "f", "e", "d", "b"]);
  });

  test("예전에 id를 path 칸에 적어 둔 것도 읽는다", () => {
    localStorage.setItem("altsis.account:teacher:commandPaletteRecent", JSON.stringify([{ label: "김별", category: "user", icon: "user", path: "user-u1" }]));
    expect(getRecentSearches()).toEqual([{ id: "user-u1", label: "김별", category: "user", icon: "user", path: undefined }]);
  });
});
