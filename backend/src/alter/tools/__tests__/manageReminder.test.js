import { expectCardSaid } from "./helpers/cardSaid.js";
import manageReminder, { pickReminders, updatePatch } from "../defs/manageReminder.tool.js";
import createReminder from "../defs/createReminder.tool.js";
import getMyTodos from "../defs/getMyTodos.tool.js";

const A = "a".repeat(24);
const B = "b".repeat(24);
const C = "c".repeat(24);
const at = (iso) => new Date(iso);
const rows = () => [
  { _id: A, title: "[피클 시험] 7R 할 일", memo: "", reminderTime: at("2026-12-15T14:50:00Z"), completed: false },
  { _id: B, title: "[피클 시험] 7R 할 일", memo: "", reminderTime: at("2026-12-18T14:59:00Z"), completed: false },
  { _id: C, title: "출석 확인", memo: "1교시 전", reminderTime: at("2026-12-16T23:00:00Z"), completed: false },
];

const makeCtx = (store = rows(), calls = []) => ({
  academyId: "acad",
  user: { _id: "u1" },
  now: "2026-12-15T13:00:00Z",
  deps: {
    listOpenReminders: async () => store.filter((row) => !row.completed),
    listDoneReminders: async () => store.filter((row) => row.completed),
    findOwnReminder: async (_a, _u, id) => store.find((row) => row._id === id) || null,
    updatePersonalReminder: async ({ id, patch }) => {
      calls.push(["update", id, patch]);
      const row = store.find((one) => one._id === id);
      Object.assign(row, patch);
      return row;
    },
    completePersonalReminder: async ({ id }) => {
      calls.push(["complete", id]);
      store.find((one) => one._id === id).completed = true;
    },
    reopenPersonalReminder: async ({ id }) => {
      calls.push(["reopen", id]);
      store.find((one) => one._id === id).completed = false;
    },
    deletePersonalReminder: async ({ id }) => {
      calls.push(["delete", id]);
      store.splice(store.findIndex((one) => one._id === id), 1);
      return true;
    },
    readReminder: async (_a, id) => store.find((row) => row._id === id) || null,
  },
});

describe("있는 리마인더 고치기·완료·지우기(#1223 #1224)", () => {
  test("이름이 여럿 맞으면 고르라고 돌려보내고, 모두라고 하면 다 담는다", () => {
    const many = pickReminders(rows(), { action: "delete", reminder: "7R 할 일" });
    expect(many.error).toContain("2개");
    expect(many.error).toContain(A);
    expect(pickReminders(rows(), { action: "delete", reminder: "7R 할 일", all: true }).rows).toHaveLength(2);
    expect(pickReminders(rows(), { action: "update", reminder: "7R 할 일", all: true }).error).toContain("하나의 id");
    expect(pickReminders(rows(), { action: "complete", reminder: B }).rows[0]._id).toBe(B);
    expect(pickReminders(rows(), { action: "complete", reminder: "없는 것" }).error).toContain("출석 확인");
  });

  test("두 건 지우기 카드는 지우기 카드이고, 누르면 둘 다 지운다", async () => {
    const store = rows();
    const calls = [];
    const ctx = makeCtx(store, calls);
    const card = await manageReminder.propose(ctx, { action: "delete", reminder: "[피클 시험] 7R 할 일", all: true });
    expectCardSaid(card, "manage_reminder");
    expect(card.summary).toContain("2건");
    expect(card.summary).toContain("지웁니다");
    expect(card.card.danger).toBe(true);
    expect(card.input.reminder).toBe(`${A},${B}`);
    const done = await manageReminder.commit(ctx, card.input, { pin: card.pin });
    expect(calls.map((one) => one[0])).toEqual(["delete", "delete"]);
    expect(done.refresh).toBe("reminders");
    expect(await manageReminder.verify(ctx, card.input, done)).toEqual({ ok: true });
  });

  test("시각 바꾸기는 새로 만들지 않고 그 리마인더를 고친다", async () => {
    const store = rows();
    const calls = [];
    const ctx = makeCtx(store, calls);
    const card = await manageReminder.propose(ctx, { action: "update", reminder: B, time: "23:50" });
    expect(card.summary).toContain("새 리마인더를 만들지 않고");
    expect(card.card.fields.find((field) => field.label === "알림 시각").value).toContain("→ 2026년 12월 18일 (금) 23:50");
    const done = await manageReminder.commit(ctx, card.input, { pin: card.pin });
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe("update");
    expect(store).toHaveLength(3);
    expect(await manageReminder.verify(ctx, card.input, done)).toEqual({ ok: true });
  });

  test("카드를 만든 뒤 바뀌었으면 저장하지 않는다", async () => {
    const store = rows();
    const ctx = makeCtx(store);
    const card = await manageReminder.propose(ctx, { action: "complete", reminder: C });
    store[2].title = "출석 확인하기";
    await expect(manageReminder.commit(ctx, card.input, { pin: card.pin })).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
  });

  test("지난 시각이나 바뀌는 값이 없으면 카드를 만들지 않는다", () => {
    const now = at("2026-12-15T13:00:00Z");
    expect(updatePatch(rows()[0], { time: "08:00" }, now).error).toContain("지난 시각");
    expect(updatePatch(rows()[2], { memo: "1교시 전" }, now).error).toContain("바꿀 값");
  });

  test("같은 내용 리마인더가 있으면 새로 만들기 카드가 그 사실을 알린다", async () => {
    const ctx = { ...makeCtx(), userMessage: "7R 할 일 알림을 오늘 밤 11시 50분으로" };
    const card = await createReminder.propose(ctx, { title: "[피클 시험] 7R 할 일", date: "2026-12-30", time: "23:50" });
    expectCardSaid(card, "create_reminder");
    expect(card.card.note).toContain("같은 내용의 리마인더가 이미 있습니다");
    expect(card.followUp).toContain("manage_reminder");
    expect(card.summary).not.toContain("manage_reminder");
  });

  test("내 할 일에 끝내지 않은 리마인더가 id와 함께 나온다", async () => {
    const ctx = {
      ...makeCtx(),
      seasonId: "s",
      school: { _id: "sc" },
    };
    ctx.deps.getSchoolTodosForUser = async () => ({ items: [] });
    ctx.deps.getCourseTodosForUser = async () => ({ items: [] });
    const out = await getMyTodos.handler(ctx, {});
    expect(out.summary).toContain("내 리마인더 3건");
    expect(out.reminders.map((one) => one.id)).toEqual([A, C, B]);
    expect(out.reminders[1].memo).toBe("1교시 전");
  });

  test("지난 리마인더가 많아도 다가오는 것을 먼저 싣고 못 실은 수를 밝힌다(#1489 재검증)", async () => {
    const old = Array.from({ length: 12 }, (_, i) => ({
      _id: String(i).padStart(24, "0"), title: `지난 시험 ${i}`, reminderTime: at(`2026-12-0${(i % 9) + 1}T01:00:00Z`), completed: false,
    }));
    const tomorrow = { _id: C, title: "[Muse 시험] 1829 리마인더 점검", reminderTime: at("2026-12-16T00:00:00Z"), completed: false };
    const ctx = { ...makeCtx([...old, tomorrow]), seasonId: "s", school: { _id: "sc" } };
    ctx.deps.getSchoolTodosForUser = async () => ({ items: [] });
    ctx.deps.getCourseTodosForUser = async () => ({ items: [] });
    const out = await getMyTodos.handler(ctx, {});
    expect(out.reminders[0]).toEqual(expect.objectContaining({ id: C }));
    expect(out.reminders[0].overdue).toBeUndefined();
    expect(out.reminders[1].overdue).toBe(true);
    expect(out.reminders).toHaveLength(10);
    expect(out.summary).toContain("내 리마인더 13건(끝내지 않은 것, 다가오는 것 1건, reminders에는 다가오는 것부터 10건만)");
  });

  test("완료한 리마인더도 알림 시각과 상관없이 할 일과 따로 알린다(#1224 17라운드)", async () => {
    const store = rows();
    store[1].completed = true; // 알림 시각이 사흘 뒤(24시간 밖)
    const ctx = makeCtx(store);
    ctx.school = { _id: "s1" };
    ctx.deps.getSchoolTodosForUser = async () => ({ items: [] });
    ctx.deps.getCourseTodosForUser = async () => ({ items: [] });
    const all = await getMyTodos.handler(ctx, {});
    expect(all.reminders.map((one) => one.id)).toEqual([A, C]);
    expect(all.doneReminders).toEqual([expect.objectContaining({ id: B, done: true })]);
    expect(all.summary).toContain("완료한 리마인더 1건(할 일 아님, doneReminders)");
    expect(all.summary).not.toContain("manage_reminder");
    expect(all.followUp).toContain("manage_reminder");
    // 이어서 지우기는 완료한 것도 이름으로 찾는다.
    const del = await manageReminder.propose(ctx, { action: "delete", reminder: B });
    expect(del.error).toBeUndefined();
  });

  test("완료한 리마인더도 되돌리거나 지울 수 있다(#1224 13라운드)", async () => {
    const store = rows();
    store[2].completed = true;
    const calls = [];
    const ctx = makeCtx(store, calls);
    const notOpen = await manageReminder.propose(ctx, { action: "complete", reminder: "출석 확인" });
    expect(notOpen.summary).toContain("끝내지 않은 리마인더 가운데");
    const back = await manageReminder.propose(ctx, { action: "reopen", reminder: "출석 확인" });
    expect(back.summary).toContain("되돌립니다");
    expect(back.card.fields[0].value).toBe("리마인더 완료 되돌리기");
    const gone = await manageReminder.propose(ctx, { action: "delete", reminder: "출석 확인" });
    expect(gone.summary).toContain("(완료)");
    await manageReminder.commit(ctx, back.input, { pin: back.pin });
    expect(calls).toEqual([["reopen", C]]);
    expect(store[2].completed).toBe(false);
  });

  test("고친 결과 문구에 리마인더 이름과 시각이 들어간다(#1224 13라운드)", async () => {
    const ctx = makeCtx();
    const card = await manageReminder.propose(ctx, { action: "update", reminder: C, time: "11:00" });
    expect(card.summary).toMatch(/알림 시각을 \S/);
    const done = await manageReminder.commit(ctx, card.input, { pin: card.pin });
    expect(done.summary.startsWith("리마인더를 「출석 확인」")).toBe(true);
  });
});

describe("manage_reminder 턴 앞 미리 읽기(따옴표 이름 대조)", () => {
  const { preread } = manageReminder;
  test("따옴표 이름이 없으면 읽지 않는다", async () => {
    let read = 0;
    const ctx = makeCtx();
    ctx.deps.listOpenReminders = async () => {
      read += 1;
      return [];
    };
    expect(await preread(ctx, "내 리마인더 보여 줘")).toBe("");
    expect(read).toBe(0);
  });
  test("없는 이름은 없다고, 끝내지 않은 리마인더와 함께 알린다", async () => {
    const note = await preread(makeCtx(), "내 리마인더 중 '[측정] 없는 알림' 시간을 내일 오전 9시로 바꿔 줘");
    expect(note).toContain("「[측정] 없는 알림」이 들어간 리마인더는 없습니다");
    expect(note).toContain("「출석 확인」");
    expect(note).toContain("도구를 부르지 말고 없다고 답하세요");
  });
  test("맞는 이름은 id를 준다", async () => {
    const note = await preread(makeCtx(), "'출석 확인' 리마인더를 완료로 해 줘");
    expect(note).toContain(`(id ${C})`);
    expect(note).not.toContain("없습니다");
  });
});
