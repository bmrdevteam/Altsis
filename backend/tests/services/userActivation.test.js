const mock_findMock = jest.fn();
const mock_updateManyMock = jest.fn();
const mock_distinctMock = jest.fn();
const mock_academyFindOneMock = jest.fn();
const mock_assertAltSeatsMock = jest.fn();

jest.mock("../../src/models/index.js", () => ({
  User: jest.fn(),
  Academy: { findOne: (...args) => mock_academyFindOneMock(...args) },
}));
jest.mock("../../src/services/entitlement.js", () => ({
  assertAltSeats: (...args) => mock_assertAltSeatsMock(...args),
}));

import { User } from "../../src/models/index.js";
import {
  annotateRegistrationsUserActive,
  listInactiveUserIds,
  MAX_BULK_ACTIVATION,
  normalizeUserIds,
  partitionActivationTargets,
  setUsersActive,
} from "../../src/services/userActivation.js";

const ID = {
  admin: "507f1f77bcf86cd799439011",
  owner: "507f1f77bcf86cd799439012",
  student: "507f1f77bcf86cd799439013",
  teacher: "507f1f77bcf86cd799439014",
  missing: "507f1f77bcf86cd799439015",
};

const mockUsers = (users) =>
  mock_findMock.mockReturnValue({
    select: () => ({ lean: () => Promise.resolve(users) }),
  });

beforeEach(() => {
  User.mockImplementation(() => ({
    find: (...args) => mock_findMock(...args),
    updateMany: (...args) => mock_updateManyMock(...args),
    distinct: (...args) => mock_distinctMock(...args),
  }));
  mock_academyFindOneMock.mockResolvedValue({ academyId: "acad" });
  mock_assertAltSeatsMock.mockResolvedValue(undefined);
  mock_updateManyMock.mockResolvedValue({});
});

describe("normalizeUserIds", () => {
  test("dedupes valid ids", () => {
    expect(normalizeUserIds([ID.student, ID.student, ID.teacher])).toEqual([
      ID.student,
      ID.teacher,
    ]);
  });
  test("rejects empty, invalid, or oversized input", () => {
    expect(normalizeUserIds([])).toBeNull();
    expect(normalizeUserIds("x")).toBeNull();
    expect(normalizeUserIds(["not-an-id"])).toBeNull();
    expect(
      normalizeUserIds(Array.from({ length: MAX_BULK_ACTIVATION + 1 }, () => ID.student))
    ).toBeNull();
  });
});

describe("partitionActivationTargets", () => {
  test("skips owner accounts and the acting user", () => {
    const { targets, skipped } = partitionActivationTargets(
      [
        { _id: ID.admin, auth: "admin" },
        { _id: ID.owner, auth: "owner" },
        { _id: ID.student, auth: "member" },
      ],
      ID.admin
    );
    expect(targets.map((u) => u._id)).toEqual([ID.student]);
    expect(skipped).toEqual([
      { _id: ID.admin, reason: "SELF" },
      { _id: ID.owner, reason: "OWNER" },
    ]);
  });
});

describe("setUsersActive", () => {
  test("deactivates only users who are active, without a seat check", async () => {
    mockUsers([
      { _id: ID.student, auth: "member" },
      { _id: ID.teacher, auth: "member", isActive: false },
    ]);
    const result = await setUsersActive(
      "acad",
      [ID.student, ID.teacher, ID.missing],
      false,
      { actorId: ID.admin }
    );
    expect(result.updated).toEqual([ID.student]);
    expect(result.skipped).toEqual([{ _id: ID.missing, reason: "NOT_FOUND" }]);
    expect(mock_assertAltSeatsMock).not.toHaveBeenCalled();
    const [filter, update] = mock_updateManyMock.mock.calls[0];
    expect(filter).toEqual({ _id: { $in: [ID.student] } });
    expect(update.$set.isActive).toBe(false);
    expect(update.$set.deactivatedAt).toBeInstanceOf(Date);
  });

  test("reactivation checks the ALT limit for the users being turned on", async () => {
    mockUsers([
      { _id: ID.student, auth: "member", isActive: false },
      { _id: ID.teacher, auth: "member" },
    ]);
    const result = await setUsersActive("acad", [ID.student, ID.teacher], true, {
      actorId: ID.admin,
    });
    expect(mock_assertAltSeatsMock).toHaveBeenCalledWith(
      "acad",
      { academyId: "acad" },
      { addCount: 1 }
    );
    expect(result.updated).toEqual([ID.student]);
    expect(mock_updateManyMock).toHaveBeenCalledWith(
      { _id: { $in: [ID.student] } },
      { $set: { isActive: true } }
    );
  });

  test("a limit error stops the update", async () => {
    mockUsers([{ _id: ID.student, auth: "member", isActive: false }]);
    const limitErr = Object.assign(new Error("ACTIVE_USER_LIMIT"), {
      code: "ACTIVE_USER_LIMIT",
      status: 403,
    });
    mock_assertAltSeatsMock.mockRejectedValue(limitErr);
    await expect(
      setUsersActive("acad", [ID.student], true, { actorId: ID.admin })
    ).rejects.toBe(limitErr);
    expect(mock_updateManyMock).not.toHaveBeenCalled();
  });

  test("no-op when nothing changes", async () => {
    mockUsers([{ _id: ID.student, auth: "member" }]);
    const result = await setUsersActive("acad", [ID.student], true, {
      actorId: ID.admin,
    });
    expect(result.updated).toEqual([]);
    expect(mock_assertAltSeatsMock).not.toHaveBeenCalled();
    expect(mock_updateManyMock).not.toHaveBeenCalled();
  });
});

describe("listInactiveUserIds", () => {
  test("queries only inactive users among unique ids", async () => {
    mock_distinctMock.mockResolvedValue([ID.teacher]);
    const result = await listInactiveUserIds("acad", [
      ID.student,
      ID.teacher,
      ID.teacher,
      null,
    ]);
    expect(result).toEqual(new Set([ID.teacher]));
    expect(mock_distinctMock).toHaveBeenCalledWith("_id", {
      _id: { $in: [ID.student, ID.teacher] },
      isActive: false,
    });
  });

  test("skips the query for an empty list", async () => {
    await expect(listInactiveUserIds("acad", [])).resolves.toEqual(new Set());
    expect(mock_distinctMock).not.toHaveBeenCalled();
  });
});

describe("annotateRegistrationsUserActive", () => {
  test("marks each registration with its user's activity", async () => {
    mock_distinctMock.mockResolvedValue([ID.teacher]);
    const regs = [
      { user: ID.student, userName: "학생" },
      { toObject: () => ({ user: ID.teacher, userName: "교사" }) },
    ];
    await expect(annotateRegistrationsUserActive("acad", regs)).resolves.toEqual([
      { user: ID.student, userName: "학생", userActive: true },
      { user: ID.teacher, userName: "교사", userActive: false },
    ]);
  });
});
