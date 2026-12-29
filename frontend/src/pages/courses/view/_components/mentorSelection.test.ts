import { buildSelectedTeachers } from "./mentorSelection";

const koo = {
  _id: "koo-id",
  userId: "koo",
  userName: "구본길",
  confirmed: true,
  isHiddenFromCalendar: true,
};

const pickedRow = (id: string, userId: string, userName: string) => ({
  _id: id,
  userId,
  userName,
  tableRowChecked: true,
});

describe("buildSelectedTeachers", () => {
  test("keeps the stored entry, approval included, for a teacher who stays", () => {
    const result = buildSelectedTeachers(
      [koo],
      [
        pickedRow("koo-id", "koo", "구본길"),
        pickedRow("cho-id", "cho", "조은길"),
      ]
    );

    expect(result).toEqual([
      koo,
      { _id: "cho-id", userId: "cho", userName: "조은길" },
    ]);
  });

  test("new teachers carry only who they are, not table state", () => {
    const [cho] = buildSelectedTeachers(
      [],
      [pickedRow("cho-id", "cho", "조은길")]
    );
    expect(cho).not.toHaveProperty("tableRowChecked");
    expect(cho).not.toHaveProperty("confirmed");
  });

  test("drops teachers who were unchecked and duplicate rows", () => {
    const result = buildSelectedTeachers(
      [koo, { _id: "cho-id", userId: "cho", userName: "조은길" }],
      [
        pickedRow("koo-id", "koo", "구본길"),
        pickedRow("koo-id", "koo", "구본길"),
      ]
    );
    expect(result).toEqual([koo]);
  });

  test("works without a previous list", () => {
    expect(buildSelectedTeachers(undefined, [])).toEqual([]);
  });
});
