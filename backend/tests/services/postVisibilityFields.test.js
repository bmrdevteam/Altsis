/**
 * 글 열람 판정(canUserSeePost)이 읽는 필드와 POST_VISIBILITY_FIELDS가 어긋나지 않게 지킨다.
 * Alter 보드 글 도구가 select를 손으로 적다 targetAudience를 빠뜨려, 교사용·관리자용 옛 글을 학생·교사에게 보여 줬다.
 * - canUserSeePost가 여러 갈래에서 읽는 글 필드는 모두 목록에 있어야 한다.
 * - 글을 골라 불러와 canUserSeePost에 넘기는 코드는 열람 필드를 손으로 적지 않고 withPostVisibilityFields를 쓴다.
 */
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { canUserSeePost } from "../../src/services/boards.js";
import { POST_VISIBILITY_FIELDS, withPostVisibilityFields } from "../../src/services/postVisibilityFields.js";

const oid = () => new mongoose.Types.ObjectId();
const viewer = { _id: oid(), userId: "viewer", auth: "member", schools: [] };
const other = { _id: oid(), userId: "writer" };

/** 글을 감싸 canUserSeePost가 읽은 맨 위 필드를 모은다. */
const readFields = (post, user = viewer, role = "student") => {
  const seen = new Set();
  const proxy = new Proxy(post, {
    get(target, key) {
      if (typeof key === "string") seen.add(key);
      return target[key];
    },
  });
  canUserSeePost(proxy, user, role);
  return seen;
};

const base = { author: other._id, authorId: other.userId, board: oid() };
const CASES = [
  { ...base, isDraft: true },
  { ...base, permissionRead: { users: [{ userId: "someone" }] } },
  { ...base, targetAudience: { type: "all" } },
  { ...base, targetAudience: { type: "custom", users: [{ userId: "someone", user: oid() }] } },
  { ...base, targetAudience: { type: "manager" } },
  { ...base, targetAudience: { type: "teacher" } },
  { ...base },
];

describe("글 열람 판정 필드", () => {
  it("canUserSeePost가 읽는 글 필드는 모두 POST_VISIBILITY_FIELDS에 있다", () => {
    const read = new Set();
    for (const post of CASES) for (const key of readFields(post)) read.add(key);
    // 다른 갈래도 확인: 작성자 본인, 아카데미 관리자
    for (const key of readFields({ ...base, author: viewer._id, authorId: viewer.userId })) read.add(key);
    for (const key of readFields({ ...base }, { ...viewer, auth: "admin" })) read.add(key);
    const missing = [...read].filter((key) => !POST_VISIBILITY_FIELDS.includes(key));
    expect(missing).toEqual([]);
    expect(read.has("targetAudience")).toBe(true);
  });

  it("withPostVisibilityFields는 받은 필드에 열람 필드를 겹치지 않게 더한다", () => {
    const fields = withPostVisibilityFields("title  author content").split(" ");
    expect(fields.filter((field) => field === "author")).toHaveLength(1);
    for (const field of ["title", "content", ...POST_VISIBILITY_FIELDS]) expect(fields).toContain(field);
  });

  it("글을 골라 불러와 열람 판정하는 코드는 열람 필드를 손으로 적지 않는다", () => {
    const root = path.resolve(__dirname, "../../src");
    const files = [];
    const walk = (dir) => {
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (name === "node_modules" || name === "__tests__" || name === "eval") continue;
        if (fs.statSync(full).isDirectory()) walk(full);
        else if (name.endsWith(".js")) files.push(full);
      }
    };
    walk(root);
    const handWritten = files.filter((file) => {
      const text = fs.readFileSync(file, "utf8");
      if (!text.includes("canUserSeePost")) return false;
      // select("… permissionRead …")처럼 열람 필드를 문자열로 적은 곳
      return /\.select\(\s*["'`][^"'`]*\b(permissionRead|targetAudience)\b/.test(text);
    });
    expect(handWritten.map((file) => path.relative(root, file))).toEqual([]);
  });
});
