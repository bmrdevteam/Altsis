import { expectCardSaid } from "./helpers/cardSaid.js";
import { Types } from "mongoose";
import managePost from "../defs/managePost.tool.js";
import { matchSettings } from "../lib/settingsCatalog.js";

// 2026-12-22 피클 #1970 71R: 「「…」 활동을 상단에 고정해 줘」가 보드 글 고정으로 가 「글을 찾지 못했다」로 끝났고,
// 「상단 고정을 풀어 줘」는 설정 찾기에서 빠졌다.
const me = new Types.ObjectId();
const manager = { _id: me, academyId: "acad", userId: "t1", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const board = { _id: "b".repeat(24), name: "[피클 시험] 71R 보드", school: "s1", schoolId: "s1" };
const form = { _id: "f".repeat(24), title: "[피클 시험] 71R 간식 신청", isDraft: false, school: "s1" };
const row = { kind: "activity", id: form._id, label: `「${form.title}」(${board.name})`, form, board };

const run = (favorites, calls = []) => ({
  user: manager,
  academyId: "acad",
  school: { _id: "s1" },
  schoolId: "s1",
  pageContext: { boardId: board._id },
  deps: {
    loadReadableBoards: async () => [{ board, role: "teacher" }],
    findPosts: async () => [],
    findPinnableActivities: async (_ctx, text) => (String(text).includes("간식") || text === form._id ? [row] : []),
    AltFormFavorite: {
      exists: async () => (favorites.has(form._id) ? { _id: 1 } : null),
      updateOne: async (key) => (calls.push(["pin", String(key.form)]), favorites.add(String(key.form))),
      deleteOne: async (key) => (calls.push(["unpin", String(key.form)]), favorites.delete(String(key.form))),
    },
  },
});

describe("보드 화면의 상단 고정: 글이 아니면 활동", () => {
  test("글을 못 찾은 고정은 같은 이름의 활동을 내 활동 목록에 고정하는 카드", async () => {
    const favorites = new Set();
    const calls = [];
    const ctx = run(favorites, calls);
    const plan = await managePost.propose(ctx, { action: "pin", post: "[피클 시험] 71R 간식 신청" });
    expectCardSaid(plan, "manage_post");
    expect(plan.summary).toBe("「[피클 시험] 71R 간식 신청」([피클 시험] 71R 보드) 활동을 내 활동 목록 맨 위에 고정합니다(나에게만 보이는 순서).");
    const done = await managePost.commit(ctx, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["pin", form._id]]);
    expect(done.summary).toBe("「[피클 시험] 71R 간식 신청」을 내 활동 목록 맨 위에 고정했습니다.");
  });

  test("고정 풀기도 같은 길이고, 이미 그 상태면 카드를 만들지 않는다", async () => {
    const favorites = new Set([form._id]);
    const ctx = run(favorites);
    const again = await managePost.propose(ctx, { action: "pin", post: "71R 간식 신청" });
    expect(again.read).toBe(true);
    const plan = await managePost.propose(ctx, { action: "unpin", post: "71R 간식 신청" });
    expect(plan.summary).toContain("내 활동 목록 고정에서 풉니다");
    await managePost.commit(ctx, plan.input, { pin: plan.pin });
    expect(favorites.has(form._id)).toBe(false);
  });

  test("글 삭제는 활동으로 넘어가지 않는다", async () => {
    const plan = await managePost.propose(run(new Set()), { action: "delete", post: "[피클 시험] 71R 간식 신청" });
    expect(plan.error).toBe("INVALID_INPUT");
  });

  test("설정 찾기는 「상단에 고정」과 「상단 고정을 풀어」를 모두 찾는다", () => {
    expect(matchSettings("「71R 간식 신청」 활동을 상단에 고정해 줘").map((s) => s.id)).toContain("activity.pinned");
    expect(matchSettings("「71R 간식 신청」 활동의 상단 고정을 풀어 줘").map((s) => s.id)).toContain("activity.pinned");
  });
});
