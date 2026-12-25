/**
 * 보드 복제·보드 템플릿 시험 자료(#2822). 실제 학교·사람 자료가 아닌 지어낸 값만 쓴다.
 * 보드 하나에 사람(멤버·작성 권한자·만든 사람)·커버 그림·학기 연결을, 문서에 작성자·대상 사람·첨부·본문 속 그림을 넣어 둔다 —
 * 템플릿과 파일에 실리면 안 되는 것이 빠지는지, 복제가 전과 같이 옮기는지를 본다.
 */
import mongoose from "mongoose";

const oid = () => new mongoose.Types.ObjectId();

/** 지어낸 사람. 템플릿·파일에 이 글자가 있으면 안 된다. */
export const BOARD_PEOPLE = /sample-member-\d|시험멤버\d|sample-writer-\d|시험작성자\d|sample-author-\d|시험저자\d|sample-maker|시험만든이/;
/** 파일 키와 그림 주소. 템플릿·파일에 이 글자가 있으면 안 된다. */
export const BOARD_FILES = /\/posts\/|\/forms\/|\/boards\/|file\/view|amazonaws|sample-cover|sample-photo|sample-plan/;

export const memberOf = (n) => ({ user: oid(), userId: `sample-member-${n}`, userName: `시험멤버${n}` });
export const writerOf = (n) => ({ user: oid(), userId: `sample-writer-${n}`, userName: `시험작성자${n}` });

/** 보드 설정. 학교와 만든 사람은 부르는 쪽이 넣는다. */
export const boardSettings = (academyId) => ({
  name: "[시험] 동아리 보드",
  description: "동아리 활동을 모으는 보드",
  boardMode: "alt",
  boardType: "official",
  contentViewMode: "blog",
  coverColor: "#14b8a6",
  coverImage: `https://sample-bucket.s3.ap-northeast-2.amazonaws.com/${academyId}/boards/sample-cover.png`,
  chatIcon: "menuBook",
  chatEnabled: true,
  notificationEvents: { newPost: true, boardInvitation: false, altFormApprovalRequest: true, altFormApprovalResult: false, formDeadlineCalendar: true },
  members: { groups: { manager: true, teacher: true, student: true, parent: false }, users: [memberOf(1), memberOf(2)] },
  writers: { groups: { manager: true, teacher: true, student: false, parent: false }, users: [writerOf(1)] },
  permissionRead: { manager: true, teacher: true, student: true, exceptions: [{ ...memberOf(3), isAllowed: false }] },
  postCount: 2,
});

/** 본문 속 그림: 서버의 파일 보기 주소, S3 서명 주소, 밖의 주소(그대로 둔다). */
export const postContent = (academyId) =>
  [
    "# 동아리 소개",
    "",
    "매주 수요일에 모입니다.",
    "",
    `![모임 사진](https://altsis.example/api/posts/file/view?key=${encodeURIComponent(`${academyId}/posts/sample-photo.png`)})`,
    "",
    `<img src="https://sample-bucket.s3.ap-northeast-2.amazonaws.com/${academyId}/posts/sample-plan.png?X-Amz-Signature=abc" alt="계획">`,
    "",
    "![밖의 그림](https://example.com/pictures/open.png)",
    "",
    "문의: 동아리 담당",
  ].join("\n");

/** 문서 둘. 보드와 작성자는 부르는 쪽이 넣는다. */
export const boardPosts = (academyId) => [
  {
    title: "[시험] 동아리 소개",
    content: postContent(academyId),
    category: "안내",
    isPinned: true,
    isDraft: false,
    viewCount: 37,
    permissionRead: { groups: { manager: true, teacher: true, student: false }, users: [memberOf(4)] },
    targetAudience: { type: "custom", users: [memberOf(5)] },
    attachments: [{ type: "file", url: "https://sample-bucket.s3.ap-northeast-2.amazonaws.com/x", fileName: "sample-plan.pdf", fileSize: 1024, mimeType: "application/pdf", key: `${academyId}/posts/sample-plan.pdf` }],
  },
  { title: "[시험] 활동 규칙", content: "1. 시간을 지킵니다.\n2. 정리하고 갑니다.", isPinned: false, isDraft: false, viewCount: 5, attachments: [] },
];
