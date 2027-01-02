import { TSeasonRegistration } from "types/seasons";
import {
  bulkUpdateData,
  childrenByParent,
  filterRegistrations,
  isCleanupTarget,
  linkText,
  parentOptions,
} from "./parentLinks";

const reg = (over: Partial<TSeasonRegistration>): TSeasonRegistration => ({
  _id: over.user ?? "r",
  user: "u",
  userId: "id",
  userName: "이름",
  ...over,
});
const p1 = { user: "p1", userId: "ys.kim", userName: "김영수" };
const p2 = { user: "p2", userId: "sw.han", userName: "한상우" };

const list: TSeasonRegistration[] = [
  reg({ user: "s1", userName: "김하늘", role: "student", parents: [p1] }),
  reg({ user: "s2", userName: "김바다", role: "student", parents: [p1] }),
  reg({ user: "s3", userName: "한지민", role: "student", parents: [p2], userActive: false }),
  reg({ user: "s4", userName: "정서아", role: "student" }),
  reg({ user: "p1", userName: "김영수", role: "parent" }),
  reg({ user: "p2", userName: "한상우", role: "parent" }),
  reg({ user: "p3", userName: "오은주", role: "parent" }),
  reg({ user: "t1", userName: "박지훈", role: "teacher" }),
];
const children = childrenByParent(list);

describe("학부모·자녀 연결", () => {
  test("학부모별 자녀를 모은다", () => {
    expect(children.get("p1")?.map((c) => c.userName)).toEqual(["김하늘", "김바다"]);
    expect(children.get("p3")).toBeUndefined();
  });

  test("정리 대상: 자녀가 없거나 모두 비활성인 학부모만", () => {
    expect(isCleanupTarget(list[4], children)).toBe(false);
    expect(isCleanupTarget(list[5], children)).toBe(true);
    expect(isCleanupTarget(list[6], children)).toBe(true);
    expect(isCleanupTarget(list[7], children)).toBe(false);
    expect(isCleanupTarget(list[3], children)).toBe(false);
  });

  test("보기별로 거른다", () => {
    expect(filterRegistrations(list, "all")).toHaveLength(8);
    expect(filterRegistrations(list, "student")).toHaveLength(4);
    expect(filterRegistrations(list, "parent").map((r) => r.user)).toEqual(["p1", "p2", "p3"]);
    expect(filterRegistrations(list, "cleanup").map((r) => r.user)).toEqual(["p2", "p3"]);
    expect(filterRegistrations([], "cleanup")).toEqual([]);
  });

  test("연결 칸: 학생은 학부모, 학부모는 자녀, 선생님은 비움", () => {
    expect(linkText(list[0], children)).toBe("김영수");
    expect(linkText(list[3], children)).toBe("");
    expect(linkText(list[4], children)).toBe("김하늘, 김바다");
    expect(linkText(list[6], children)).toBe("");
    expect(linkText(list[7], children)).toBe("");
  });

  test("고를 수 있는 학부모: 학부모 등록 먼저, 그다음 선생님. 학생은 없다", () => {
    expect(parentOptions(list).map((o) => o.user)).toEqual(["p1", "p2", "p3", "t1"]);
  });

  test("고치는 사람 자신은 고를 수 없다(학부모를 학생으로 바꿀 때)", () => {
    expect(parentOptions(list, ["p2", "t1"]).map((o) => o.user)).toEqual(["p1", "p3"]);
  });
});

describe("일괄 수정 본문", () => {
  const row = { grade: "10", group: "1반", teacher: "t1", subTeacher: "t2" };

  test("건드리지 않은 칸은 줄마다 지금 값을 둔다", () => {
    expect(bulkUpdateData(row, { role: "student", parents: ["p1"] })).toEqual({
      role: "student",
      grade: "10",
      group: "1반",
      teacher: "t1",
      subTeacher: "t2",
      parents: ["p1"],
    });
  });

  test("고른 학부모는 이미 연결된 학부모에 더한다", () => {
    const linked = { ...row, parents: [p2] };
    expect(bulkUpdateData(linked, { role: "student", parents: ["p1"] }).parents).toEqual(["p2", "p1"]);
    expect(bulkUpdateData(linked, { role: "student", parents: ["p2"] }).parents).toEqual(["p2"]);
    // 골랐다가 지운 것은 원래 연결을 끊지 않는다
    expect(bulkUpdateData(linked, { role: "student", parents: [] })).not.toHaveProperty("parents");
  });

  test("고친 칸만 바뀌고, 비운 칸은 비워진다", () => {
    expect(bulkUpdateData(row, { role: "student", grade: "", teacher: null, subTeacher: "t9" })).toEqual({
      role: "student",
      grade: "",
      group: "1반",
      teacher: undefined,
      subTeacher: "t9",
    });
  });

  test("역할을 고르지 않으면 섞어 표시해도 저마다의 역할이 남는다", () => {
    expect(bulkUpdateData({ ...row, role: "teacher" }, { grade: "11" }).role).toBe("teacher");
    expect(bulkUpdateData({ ...row, role: "student" }, { grade: "11" }).role).toBe("student");
  });

  test("학생이 아니면 학부모 연결을 보내지 않는다", () => {
    expect(bulkUpdateData(row, { role: "teacher", parents: ["p1"] })).not.toHaveProperty("parents");
  });
});
