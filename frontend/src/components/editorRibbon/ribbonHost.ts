import { createContext, ReactNode, useContext } from "react";

/** 편집기를 둔 화면이 도구 줄에 더하는 것. 문서 쓰기와 활동 양식 칸이 「파일」과 「디자인」을 채운다. */
export type TRibbonHost = { file?: ReactNode; design?: ReactNode };

const RibbonHost = createContext<TRibbonHost>({});
export const RibbonHostProvider = RibbonHost.Provider;
export const useRibbonHost = () => useContext(RibbonHost);
