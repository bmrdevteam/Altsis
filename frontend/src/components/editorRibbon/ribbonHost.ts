import { createContext, ReactNode, useContext } from "react";

/** 편집기를 둔 화면이 도구 줄에 주는 것. 문서 쓰기와 활동 양식 칸이 채운다. */
export type TRibbonHost = {
  /** 「파일」 탭에 더하는 도구 */
  file?: ReactNode;
  /** 「디자인」 탭의 도구 */
  design?: ReactNode;
  /** 내려받는 파일과 인쇄의 이름 */
  title?: string;
  /** 전체 화면에서도 쓰는 저장 */
  onSave?: () => void;
  /** 제 단축키로 인쇄하는 편집기(한글)가 부른다 */
  onPrint?: () => void;
  /** 칸이 작아 전체 화면 단추를 둔다. 글 에디터에는 늘 있다. */
  expandable?: boolean;
  /** 도구 줄 오른쪽 */
  trail?: ReactNode;
};

const RibbonHost = createContext<TRibbonHost>({});
export const RibbonHostProvider = RibbonHost.Provider;
export const useRibbonHost = () => useContext(RibbonHost);
