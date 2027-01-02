import { readAllPosts } from "./allPosts";

const post = (n: number) => ({ _id: `p${n}`, title: `글 ${n}` } as any);

test("100개가 넘어도 끝까지 이어 읽고, 겹친 글은 한 번만 둔다", async () => {
  const pages: any = {
    0: { posts: [post(1), post(2)], hasMore: true },
    100: { posts: [], hasMore: true }, // 볼 수 없는 글만 있는 묶음에서 멈추지 않는다
    200: { posts: [post(2), post(3)], hasMore: false },
  };
  const read = jest.fn(async ({ query }: any) => pages[query.skip]);
  const shown: number[] = [];
  const all = await readAllPosts(read, { board: "b1" }, (posts) => shown.push(posts.length));
  expect(all.map((one) => one._id)).toEqual(["p1", "p2", "p3"]);
  expect(shown).toEqual([2, 2]);
  expect(read.mock.calls.map(([{ query }]) => query.skip)).toEqual([0, 100, 200]);
});
