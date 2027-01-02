/** 보드의 글을 끝까지 읽는다. 서버는 한 번에 100개까지만 주므로 이어서 읽는다(#3224: 20개만 읽어 나머지가 목록·검색에서 빠졌다). */
import { TPost } from "types/post";

const PAGE = 100;

type TRead = (props: {
  query: { board: string; limit: number; skip: number; includeContent?: string };
}) => Promise<{ posts: TPost[]; hasMore: boolean }>;

/** onPage: 첫 묶음부터 바로 보이고 싶을 때, 지금까지 읽은 글을 받는다 */
export const readAllPosts = async (
  read: TRead,
  query: { board: string; includeContent?: string },
  onPage?: (posts: TPost[]) => void
): Promise<TPost[]> => {
  const found = new Map<string, TPost>(); // 읽는 사이 새 글이 올라와 한 칸씩 밀려도 같은 글이 두 번 나오지 않게
  for (let skip = 0; ; skip += PAGE) {
    const { posts, hasMore } = await read({ query: { ...query, limit: PAGE, skip } });
    posts.forEach((post) => found.set(post._id, post));
    if (!hasMore) return Array.from(found.values());
    onPage?.(Array.from(found.values()));
  }
};
