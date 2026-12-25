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
  beforeEach(() => localStorage.clear());

  test("다시 고르면 맨 앞으로 오고 다섯 명까지만 남는다", () => {
    let uids: string[] = [];
    for (const uid of ["a", "b", "c", "d", "e", "f", "c"]) uids = addRecentUid("s", uids, uid);
    expect(uids).toEqual(["c", "f", "e", "d", "b"]);
    expect(readRecentUids("s")).toEqual(uids);
    expect(clearRecentUids("s")).toEqual([]);
    expect(readRecentUids("s")).toEqual([]);
  });

  test("지난 학기에 기억한 학생은 이번 학기 등록으로 열고, 명단에 없으면 뺀다", () => {
    localStorage.setItem(
      "docsStudentPickerRecent_s",
      JSON.stringify([
        { rid: "old1", uid: "a", label: "가" },
        { rid: "old2", uid: "gone", label: "나" },
      ])
    );
    expect(recentOptions([option("a", "new1")], readRecentUids("s")).map((o) => o.rid)).toEqual(["new1"]);
  });

  test("깨진 값은 빈 목록", () => {
    localStorage.setItem("docsStudentPickerRecent_s", "{");
    expect(readRecentUids("s")).toEqual([]);
    localStorage.setItem("docsStudentPickerRecent_s", '{"a":1}');
    expect(readRecentUids("s")).toEqual([]);
  });
});
