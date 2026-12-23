import { authorizeSheetRowFieldUpdate } from "../../src/utils/sheetRowUpdate.js";

const approvalField = { _id: "approval", type: "approval", permission: "owner" };
const textField = { _id: "text", type: "text", permission: "respondent" };

describe("authorizeSheetRowFieldUpdate", () => {
  test("approval action requires an approved/rejected transition by current approver", () => {
    expect(
      authorizeSheetRowFieldUpdate({
        field: approvalField,
        value: { status: "pending", version: 2 },
        isAdmin: true,
        canApproveAny: false,
        isCurrentFieldApprover: false,
      })
    ).toMatchObject({ ok: false, message: "잘못된 승인 상태입니다." });

    expect(
      authorizeSheetRowFieldUpdate({
        field: approvalField,
        value: { status: "approved" },
        isAdmin: true,
        canApproveAny: false,
        isCurrentFieldApprover: false,
      })
    ).toMatchObject({ ok: false, message: "현재 결재 권한이 없습니다." });

    expect(
      authorizeSheetRowFieldUpdate({
        field: approvalField,
        value: { status: "approved" },
        isAdmin: false,
        canApproveAny: true,
        isCurrentFieldApprover: true,
      })
    ).toEqual({ ok: true, kind: "approval" });

    expect(
      authorizeSheetRowFieldUpdate({
        field: approvalField,
        value: { status: "cancelled" },
        isAdmin: true,
        canApproveAny: false,
        isCurrentFieldApprover: false,
        canCancelThisField: false,
      })
    ).toMatchObject({ ok: false, message: "승인 취소 권한이 없습니다." });

    expect(
      authorizeSheetRowFieldUpdate({
        field: approvalField,
        value: { status: "cancelled" },
        isAdmin: false,
        canApproveAny: false,
        isCurrentFieldApprover: false,
        canCancelThisField: true,
      })
    ).toEqual({ ok: true, kind: "approvalCancel" });
  });

  test("current approver cannot write unknown, owner, or complex fields", () => {
    const base = {
      value: "변조",
      isAdmin: false,
      canApproveAny: true,
      isCurrentFieldApprover: false,
    };
    expect(authorizeSheetRowFieldUpdate({ ...base, field: null }).ok).toBe(false);
    expect(
      authorizeSheetRowFieldUpdate({
        ...base,
        field: { ...textField, permission: "owner" },
      }).ok
    ).toBe(false);
    expect(
      authorizeSheetRowFieldUpdate({
        ...base,
        field: { ...textField, type: "link" },
      }).ok
    ).toBe(false);
  });

  test("current approver may rewrite respondent files; owner files stay locked", () => {
    const files = [{ key: "k", originalName: "a.pdf" }];
    expect(
      authorizeSheetRowFieldUpdate({
        field: { _id: "file", type: "file", permission: "respondent" },
        value: files,
        isAdmin: false,
        canApproveAny: true,
        isCurrentFieldApprover: false,
      })
    ).toEqual({ ok: true, kind: "field" });
    expect(
      authorizeSheetRowFieldUpdate({
        field: { _id: "file", type: "file", permission: "owner" },
        value: files,
        isAdmin: false,
        canApproveAny: true,
        isCurrentFieldApprover: false,
      })
    ).toMatchObject({ ok: false, message: "수정 권한이 없습니다." });
    expect(
      authorizeSheetRowFieldUpdate({
        field: { _id: "file", type: "file", permission: "owner" },
        value: files,
        isAdmin: true,
        canApproveAny: false,
        isCurrentFieldApprover: false,
      })
    ).toEqual({ ok: true, kind: "field" });
  });

  test("admin and current approver may rewrite pick circulation; others and fixed cannot", () => {
    const pick = { _id: "circ", type: "circulation", circulation: { mode: "pick", users: [] } };
    const fixed = { ...pick, circulation: { mode: "fixed", users: [] } };
    const off = { ...pick, circulation: { mode: "off", users: [] } };
    const payload = [{ user: "u1", userId: "jo", userName: "조" }];

    expect(
      authorizeSheetRowFieldUpdate({
        field: pick,
        value: payload,
        isAdmin: true,
        canApproveAny: false,
        isCurrentFieldApprover: false,
      })
    ).toEqual({ ok: true, kind: "circulation" });
    expect(
      authorizeSheetRowFieldUpdate({
        field: pick,
        value: payload,
        isAdmin: false,
        canApproveAny: true,
        isCurrentFieldApprover: false,
      })
    ).toEqual({ ok: true, kind: "circulation" });
    expect(
      authorizeSheetRowFieldUpdate({
        field: pick,
        value: payload,
        isAdmin: false,
        canApproveAny: false,
        isCurrentFieldApprover: false,
      })
    ).toMatchObject({ ok: false, message: "수정 권한이 없습니다." });
    expect(
      authorizeSheetRowFieldUpdate({
        field: fixed,
        value: payload,
        isAdmin: true,
        canApproveAny: true,
        isCurrentFieldApprover: false,
      })
    ).toMatchObject({ ok: false, message: "제출된 회람자는 변경할 수 없습니다." });
    expect(
      authorizeSheetRowFieldUpdate({
        field: off,
        value: payload,
        isAdmin: true,
        canApproveAny: true,
        isCurrentFieldApprover: false,
      })
    ).toMatchObject({ ok: false, message: "제출된 회람자는 변경할 수 없습니다." });
  });

  test("current approver may edit a simple respondent field and admin may edit known fields", () => {
    expect(
      authorizeSheetRowFieldUpdate({
        field: textField,
        value: "수정",
        isAdmin: false,
        canApproveAny: true,
        isCurrentFieldApprover: false,
      })
    ).toEqual({ ok: true, kind: "field" });
    expect(
      authorizeSheetRowFieldUpdate({
        field: { ...textField, permission: "owner" },
        value: "관리자 수정",
        isAdmin: true,
        canApproveAny: false,
        isCurrentFieldApprover: false,
      })
    ).toEqual({ ok: true, kind: "field" });
  });

  test("line edit is allowed only for the current approver, even for admins", () => {
    const base = {
      field: approvalField,
      value: { lineEdit: { steps: [] } },
      canApproveAny: true,
    };
    expect(
      authorizeSheetRowFieldUpdate({
        ...base,
        isAdmin: true,
        isCurrentFieldApprover: false,
      })
    ).toMatchObject({ ok: false, message: "현재 결재 권한이 없습니다." });
    expect(
      authorizeSheetRowFieldUpdate({
        ...base,
        isAdmin: false,
        isCurrentFieldApprover: true,
      })
    ).toEqual({ ok: true, kind: "approvalLineEdit" });
  });
});
