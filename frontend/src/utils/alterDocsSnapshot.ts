/**
 * 보드 문서 탭이 Alter에 알리는 화면 문맥(#772). AltDocsView.tsx에서 옮겼다(#1699, 큰 파일 나누기).
 * 문서 탭은 볼 수 있는 글을 모두 읽으므로(utils/allPosts.ts) 그 수가 보드의 글 수다(#1699·#3224).
 * 수업 문서 탭(inCourse)은 「수업」으로 부른다(#708).
 */
import { localDateText } from "utils/localDateText";
import { alterBoardPlace } from "utils/alterBoardPlace";
import { TPost } from "types/post";

const ITEM_MAX = 30;

export const docsChatSnapshot = (
  boardName: string | undefined,
  posts: TPost[],
  { inCourse = false, blog = false }: { inCourse?: boolean; blog?: boolean } = {}
) => {
  const place = alterBoardPlace(boardName, inCourse);
  return {
    summary:
      `${place.place} 문서 탭의 글 ${posts.length}개` +
      (posts.length > ITEM_MAX ? `(아래에는 ${ITEM_MAX}개만 적었다)` : "") +
      `. 글 본문·댓글은 보드 글 읽기로 읽는다.${inCourse ? ` ${alterBoardPlace(boardName, true).note}` : ""}`,
    items: posts.slice(0, ITEM_MAX).map((one) => ({
      id: one._id,
      kind: "post" as const,
      title: one.title || "글",
      fields: {
        상태: one.isDraft ? "비공개" : "공개",
        작성자: one.authorName || "",
        날짜: localDateText(one.createdAt),
        조회: String(one.viewCount ?? 0),
        ...(blog && one.content ? { 본문: String(one.content).slice(0, 300) } : {}),
      },
    })),
    isPartial: posts.length > ITEM_MAX,
    totalCount: posts.length,
  };
};
