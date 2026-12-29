import { accountLocal, setStorageAccount } from "utils/accountStorage";
import { addRecentUid, clearRecentUids, readRecentUids, recentOptions } from "./recentStudents";
import { StudentOption } from "./studentSearchOptions";

const option = (uid: string, rid: string): StudentOption => ({
  uid,
  rid,
  label: uid,
  summary: uid,
  description: "",
  searchText: uid,
});

describe("recentStudents", () => {
  beforeEach(() => {
    localStorage.clear();
    setStorageAccount("teacher");
  });
  afterEach(() => setStorageAccount(null));

  test("같은 브라우저의 다른 계정에는 보이지 않는다", () => {
    addRecentUid("s", [], "a");
    setStorageAccount("other");
    expect(readRecentUids("s")).toEqual([]);
  });

  test("다시 고르면 맨 앞으로 오고 다섯 명까지만 남는다", () => {
    let uids: string[] = [];
    for (const uid of ["a", "b", "c", "d", "e", "f", "c"]) uids = addRecentUid("s", uids, uid);
    expect(uids).toEqual(["c", "f", "e", "d", "b"]);
    expect(readRecentUids("s")).toEqual(uids);
    expect(clearRecentUids("s")).toEqual([]);
    expect(readRecentUids("s")).toEqual([]);
  });

  test("지난 학기에 기억한 학생은 이번 학기 등록으로 열고, 명단에 없으면 뺀다", () => {
    accountLocal.setItem(
      "docsStudentPickerRecent_s",
      JSON.stringify([
        { rid: "old1", uid: "a", label: "가" },
        { rid: "old2", uid: "gone", label: "나" },
      ])
    );
    expect(recentOptions([option("a", "new1")], readRecentUids("s")).map((o) => o.rid)).toEqual(["new1"]);
  });

  test("깨진 값은 빈 목록", () => {
    accountLocal.setItem("docsStudentPickerRecent_s", "{");
    expect(readRecentUids("s")).toEqual([]);
    accountLocal.setItem("docsStudentPickerRecent_s", '{"a":1}');
    expect(readRecentUids("s")).toEqual([]);
  });
});
