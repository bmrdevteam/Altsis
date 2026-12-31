/**
 * 답을 받지 못한 말을 다시 보낸 턴은 대화에 남은 그 줄을 이어 쓴다.
 * 「다시 시도」와 끊긴 뒤 저절로 다시 보내기가 같은 대화로 같은 말을 보내, 대화를 다시 열면 내 말이 두 번 보였다(#746).
 */
const text = (value) => String(value || "").trim();
const filesOf = (list = []) => (list || []).map((file) => String(file?.key || file?.name || "")).sort().join("\n");

/**
 * @param {object} Message 대화 메시지 모델
 * @returns {Promise<object|null>} 이어 쓴 사용자 메시지. 마지막 줄이 답이거나 다른 말·다른 파일이면 null이고 새 줄을 만든다.
 */
export const reuseUnansweredAsk = async (Message, { conversation, content, fields = {} }) => {
  const last = await Message.findOne({ conversation }).sort({ createdAt: -1, _id: -1 }).lean();
  if (last?.role !== "user" || !text(content) || text(last.content) !== text(content)) return null;
  if (filesOf(last.attachments) !== filesOf(fields.attachments)) return null;
  return Message.findOneAndUpdate({ _id: last._id, role: "user" }, { $set: fields }, { new: true }).lean();
};
