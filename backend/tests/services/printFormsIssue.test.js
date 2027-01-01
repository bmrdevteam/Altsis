/**
 * 출력 양식 발급 설정(services/printForms.js)과 발급 도우미(services/docIssue.js)의 순수 부분.
 */
jest.mock("../../src/services/notifications.js", () => ({
  sendAutoNotification: jest.fn(async () => []),
}));

import {
  issueApprovalField,
  issueSettings,
  sanitizeIssueSettings,
  studentCanViewLive,
} from "../../src/services/printForms.js";
import {
  copyIssueFiles,
  issueFileKey,
  sanitizeFilled,
} from "../../src/services/docIssue.js";
import { approvalTouched } from "../../src/services/docRequests.js";

describe("issue settings", () => {
  test("설정이 없는 양식은 지금처럼 실시간 보기만", () => {
    expect(issueSettings({})).toMatchObject({ view: "live", request: false, direct: false });
    expect(studentCanViewLive({})).toBe(true);
    expect(studentCanViewLive({ issue: { view: "issued" } })).toBe(false);
  });

  test("인쇄 단추: 적힌 적 없으면 허용, 끈 것만 끔으로 저장", () => {
    expect(issueSettings({}).print).toBe(true);
    expect(issueSettings({ issue: { print: false } }).print).toBe(false);
    expect(sanitizeIssueSettings({ view: "live" }).value.print).toBe(true);
    expect(sanitizeIssueSettings({ view: "live", print: false }).value.print).toBe(false);
  });

  test("결재선은 보드 결재 칸과 같은 모양으로 넘긴다", () => {
    const steps = [{ order: 0, label: "담임", mode: "pick" }];
    expect(issueApprovalField({ title: "재학증명서", issue: { approvalLine: { steps } } })).toMatchObject({
      label: "재학증명서",
      required: true,
      approvalLine: { steps },
    });
  });

  test("검사: 보기 방식, 신청엔 결재 단계, 지정 결재자", () => {
    expect(sanitizeIssueSettings({ view: "x" }).ok).toBe(false);
    expect(sanitizeIssueSettings({ view: "both", request: true }).message).toMatch("결재 단계");
    expect(
      sanitizeIssueSettings({ view: "both", request: true, approvalLine: { steps: [{ mode: "fixed" }] } }).ok
    ).toBe(false);
    const ok = sanitizeIssueSettings({
      view: "issued",
      request: true,
      direct: true,
      approvalLine: {
        steps: [
          { label: " 담임 ", mode: "pick" },
          { label: "", mode: "fixed", approver: { userId: "boss", userName: "교장" } },
        ],
        circulation: { mode: "fixed", users: [{ userId: "clerk" }] },
      },
    });
    expect(ok.ok).toBe(true);
    expect(ok.value.approvalLine.steps).toEqual([
      { order: 0, label: "담임", mode: "pick" },
      { order: 1, label: "2차 승인", mode: "fixed", approver: { user: undefined, userId: "boss", userName: "교장" } },
    ]);
    expect(ok.value.approvalLine.circulation.users).toHaveLength(1);
  });

  test("신청을 껐으면 아직 사람을 안 정한 결재선·회람이 저장을 막지 않는다", () => {
    const approvalLine = { steps: [{ label: "담임", mode: "fixed" }], circulation: { mode: "fixed", users: [] } };
    expect(sanitizeIssueSettings({ view: "live", request: true, approvalLine }).ok).toBe(false);
    const off = sanitizeIssueSettings({ view: "live", request: false, approvalLine });
    expect(off.ok).toBe(true);
    expect(off.value.approvalLine.steps).toEqual([{ order: 0, label: "담임", mode: "fixed" }]);
    // 그대로 다시 켜면 사람을 정하라고 한다
    expect(sanitizeIssueSettings({ ...off.value, request: true }).ok).toBe(false);
  });
});

describe("docIssue helpers", () => {
  test("사본 키", () => {
    expect(issueFileKey("acad", "iid", "acad/archive/abc.PNG", 2)).toBe("acad/docissue/iid/2.PNG");
    expect(issueFileKey("acad", "iid", "acad/archive/abc", 0)).toBe("acad/docissue/iid/0");
  });

  test("입력 칸 값은 화면이 내는 꼴만, 위험한 키는 버린다", () => {
    const filled = sanitizeFilled({ a: "1", b: 2, c: { x: 1 }, __proto__: "x", ["k".repeat(200)]: "y" });
    expect(filled).toEqual({ a: "1", b: "2" });
    const photo = { key: "a/forms/p.png", originalName: "p.png", mimeType: "image/png" };
    expect(sanitizeFilled({ check: { label: "동의", evil: 1 }, files: [{ ...photo, evil: 1 }, { key: 3 }], none: [] })).toEqual({ check: { label: "동의" }, files: [photo] });
    expect(sanitizeFilled(null)).toEqual({});
    expect(sanitizeFilled(["a"])).toEqual({});
  });

  test("파일을 사본으로 바꾸고, 복사가 실패하면 원본 키를 둔다", async () => {
    const formArchive = [{ label: "인적 사항", fields: [{ label: "사진", type: "file-image" }, { label: "서류", type: "file" }] }];
    const archive = {
      "인적 사항": {
        사진: { key: "a/archive/p.png", originalName: "p.png" },
        서류: { key: "a/archive/d.pdf", originalName: "d.pdf" },
      },
    };
    const copied = [];
    const copy = async (from, to) => {
      if (from.endsWith(".pdf")) throw new Error("nope");
      copied.push([from, to]);
    };
    const out = await copyIssueFiles({ academyId: "a", issueId: "i", archive, formArchive, copy });
    expect(copied).toEqual([["a/archive/p.png", "a/docissue/i/0.png"]]);
    expect(out.archive["인적 사항"].사진.key).toBe("a/docissue/i/0.png");
    expect(out.archive["인적 사항"].서류.key).toBe("a/archive/d.pdf");
    expect(archive["인적 사항"].사진.key).toBe("a/archive/p.png");
    expect(out.files.map((f) => f.key)).toEqual(["a/docissue/i/0.png", "a/archive/d.pdf"]);
  });
});

describe("docRequest helpers", () => {
  test("결재가 움직였는지", () => {
    expect(approvalTouched({ steps: [{ status: "pending" }, { status: "waiting" }] })).toBe(false);
    expect(approvalTouched({ steps: [{ status: "approved", actedAt: "x" }] })).toBe(true);
  });
});
