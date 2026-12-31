/** 채팅 첨부를 새 탭으로 연다. 메시지에는 보낸 쪽이 적은 주소가 남아 있을 수 있어 웹 주소(http·https)만 연다. */
const WEB_ADDRESS = /^https?:\/\//i;

export const openChatAttachment = (url?: string) => {
  if (typeof url === "string" && WEB_ADDRESS.test(url)) window.open(url, "_blank", "noopener,noreferrer");
};
