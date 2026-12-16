/**
 * 사용자 말이 지금 연 화면의 대상을 가리키는가("이 글", "지금 연 글", "현재 글").
 * 그러면 모델이 앞 대화의 다른 글 제목을 넣어도 연 글을 고른다(#773). "그 글"은 앞 대화를 가리킬 수 있어 넣지 않는다.
 * write_post가 고칠 글을 고를 때(tools/lib/postPick.js)와 열린 글을 잡을 때 같이 쓴다(#1311에서 이리 옮김).
 */
const THIS_POST_RE = /(?:^|[\s"'「(])(?:이|현재|지금\s*(?:연|열어\s*둔|보는|열린)|열어\s*둔|이\s*화면의?)\s*(?:글|게시물|게시글|공지)(?!자|씨)/;

export const pointsAtOpenPost = (message) => THIS_POST_RE.test(String(message || ""));

// "이 보드", "지금 보드", "여기 게시판"처럼 지금 연 보드를 가리키는 말(readBoardPosts #888에서 이리 옮김, #1494).
const THIS_BOARD_RE = /(?<![가-힣])(이|지금|현재|여기|열린|연)\s*(보드|게시판)/;

/** 사용자 말이 지금 연 보드를 가리키는가. 보드 고르기(tools/lib/boardTargets.js pickBoard)와 글 읽기가 같이 쓴다. */
export const pointsAtOpenBoard = (message) => THIS_BOARD_RE.test(String(message || ""));
