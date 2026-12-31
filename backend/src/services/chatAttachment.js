/**
 * 채팅 메시지의 첨부. 보내는 쪽은 업로드가 돌려준 키를 다시 보내므로, 그 키가 이 방에 올린 파일일 때만 저장한다(키가 없으면 거절).
 * 보여 줄 때는 이 학원의 채팅 파일에만 주소를 붙인다(전에 저장된 메시지도 같다).
 */
import { signUrlForView } from "../_s3/fileBucket.js";
import { FIELD_INVALID } from "../messages/index.js";
import { isAcademyFileKey } from "../utils/academyFileKey.js";

const VIEW_SECONDS = 3600;

/**
 * 메시지에 저장할 첨부.
 * @param {{ academyId: string, roomId: unknown, attachment?: object }} args attachment: 요청 본문의 첨부
 * @returns {{ attachment?: object, error?: { status: number, message: string } }}
 */
export const chatAttachmentInput = ({ academyId, roomId, attachment }) => {
  if (!attachment) return {};
  const { url, fileName, fileSize, mimeType, key } = attachment;
  if (!isAcademyFileKey(academyId, `chat/${roomId}`, key)) {
    return { error: { status: 400, message: FIELD_INVALID("attachment") } };
  }
  return { attachment: { url, fileName, fileSize, mimeType, key } };
};

/** 응답용 첨부: 이 학원의 채팅 파일이면 볼 수 있는 주소를 붙이고, 아니면 그대로 둔다. */
export const viewableChatAttachment = (academyId, attachment) =>
  isAcademyFileKey(academyId, "chat", attachment?.key)
    ? { ...attachment, url: signUrlForView(attachment.key, VIEW_SECONDS) }
    : attachment;
