import { afterRowWrite, getSchoolTodosCached } from "./schoolTodosCache";

// #2663: 응답·승인·채점을 저장하면 할 일 캐시를 비우고 신호를 보낸다(보드 탭·사이드바가 다시 읽음).
test("행을 쓰는 API가 성공하면 캐시를 비우고 신호를 보낸다", async () => {
  let heard = 0;
  window.addEventListener("altsis:todos-changed", () => (heard += 1));
  let fetched = 0;
  const fetcher = async () => ((fetched += 1), { items: [], count: fetched });
  await getSchoolTodosCached("s:", fetcher);
  await getSchoolTodosCached("s:", fetcher);
  expect(fetched).toBe(1);
  const save = afterRowWrite(async (n: number) => n * 2);
  expect(await save(3)).toBe(6);
  expect(heard).toBe(1);
  await getSchoolTodosCached("s:", fetcher);
  expect(fetched).toBe(2);
  await expect(afterRowWrite(async () => { throw new Error("x"); })()).rejects.toThrow("x");
  expect(heard).toBe(1);
});
