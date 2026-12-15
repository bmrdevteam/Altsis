import { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * 채팅 창 안에서 여는 모달과 사진 크게 보기를 문서 맨 끝(body)으로 옮겨 그린다.
 * 채팅 창(z-index 1100~1300)이 따로 쌓이는 층이라, 그 안에 둔 모달은 아무리 z-index를
 * 높여도 휴대폰 화면 왼쪽 위 메뉴 버튼(z-index 2000)보다 아래에 깔려 그 버튼만 밝게 남았다.
 */
const ChatPortal = ({ children }: { children: ReactNode }) =>
  typeof document === "undefined" ? (
    <>{children}</>
  ) : (
    createPortal(children, document.body)
  );

export default ChatPortal;
