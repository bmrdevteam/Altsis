import type { ReactNode } from "react";
import i18n from "i18n";
import type { ChatMessage } from "./chatMessage";
import { isDocumentDraft, TAlterDraftResult } from "./types";
import style from "./OlderVersion.module.scss";

const nameOf = (draft?: TAlterDraftResult | null) => (isDocumentDraft(draft) ? (draft.title || "").trim() : "");

/** 이 문서를 고친 판(같은 이름의 문서)이 뒤의 답에 있는가. 이름이 없는 문서는 견주지 않는다. */
export const revisedLater = (draft: TAlterDraftResult | null | undefined, later: ChatMessage[]): boolean => {
  const name = nameOf(draft);
  return Boolean(name) && later.some((msg) => msg.role === "assistant" && nameOf(msg.draft) === name);
};

/**
 * 고친 판이 나온 앞 문서 카드는 한 줄로 접는다. 고칠 때마다 같은 제목 카드가 그대로 쌓여 어느 것이 지금 문서인지 알 수 없었다
 * (#2847 33~36묶음). 앞 판이 다시 필요할 수 있어 지우지 않고 펼쳐 보게 한다.
 */
const OlderVersion = ({ draft, later, children }: { draft?: TAlterDraftResult | null; later: ChatMessage[]; children: ReactNode }) =>
  revisedLater(draft, later) ? (
    <details className={style.older} data-older-version="">
      <summary>{i18n.t("alter:draft.olderVersion", { title: nameOf(draft) })}</summary>
      {children}
    </details>
  ) : (
    <>{children}</>
  );

export default OlderVersion;
