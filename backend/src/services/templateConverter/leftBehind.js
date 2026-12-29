/**
 * 템플릿으로 담을 때 빠지는 파일의 수. 변환기는 본문에 박힌 그림의 파일 주소와 첨부 파일을 싣지 않으므로(boardPost.js·boardActivity.js의 표),
 * 담은 사람이 모르고 지나가지 않게 저장 응답에 수를 함께 준다. DB를 읽거나 쓰지 않는다.
 */
import { countFileUrls } from "./fileUrls.js";

const listOf = (value) => (Array.isArray(value) ? value : []);
const ofText = ({ content, attachments }) => countFileUrls(content) + listOf(attachments).length;

/** 보드 활동 하나: 칸마다의 첨부와 안내 글 속 그림 */
const ofActivity = (activity) => listOf(activity?.fields).reduce((sum, field) => sum + ofText(field ?? {}), 0);

/**
 * @param {{ activities?: object[], posts?: object[] }} content 템플릿에 담는 활동과 문서
 * @returns {number} 빠지는 그림·첨부의 수
 */
export const filesLeftBehind = ({ activities, posts }) =>
  listOf(activities).reduce((sum, activity) => sum + ofActivity(activity), 0) + listOf(posts).reduce((sum, post) => sum + ofText(post ?? {}), 0);
