/**
 * 보드 문서 탭이 Alter에 알리는 화면 문맥(#772). AltDocsView.tsx에서 옮겼다(#1699, 큰 파일 나누기).
 * 문서 탭은 최근 DOCS_PAGE개만 불러온다. 그 수를 보드 전체 글 수로 답하지 않게 밝힌다(#1699:
 * 「전체 20건 중 안 읽음 17건」이라 답했는데 보드에는 39건, 안 읽음 19건이 있었다).
 * 수업 문서 탭(inCourse)은 「수업」으로 부른다(#708).
 */
import { localDateText } from "utils/localDateText";
import { alterBoardPlace } from "utils/alterBoardPlace";
import { TPost } from "types/post";

/** 문서 탭이 한 번에 불러오는 글 수(서버 기본값과 같음). 더 있으면 화면에 보이지 않는다. */
export const DOCS_PAGE = 20;
const ITEM_MAX = 30;

export const docsChatSnapshot = (
  boardName: string | undefined,
  posts: TPost[],
  { inCourse = false, blog = false }: { inCourse?: boolean; blog?: boolean } = {}
) => {
  const place = alterBoardPlace(boardName, inCourse);
  const more = posts.length >= DOCS_PAGE;
  return {
    summary:
      `${place.place} 문서 탭에 불러온 최근 글 ${posts.length}개` +
      (more ? `(화면은 최근 ${DOCS_PAGE}개만 불러온다. 보드 전체 글 수·안 읽은 글 수가 아니니 그 수는 보드 글 읽기로 센다)` : "") +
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
    isPartial: posts.length > ITEM_MAX || more,
    totalCount: posts.length,
  };
};
