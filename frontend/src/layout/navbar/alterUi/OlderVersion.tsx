import { createContext, ReactNode, useContext } from "react";
import i18n from "i18n";
import type { ChatMessage } from "./chatMessage";
import { isDocumentDraft, TAlterDocumentDraftResult, TAlterDraftResult } from "./types";
import style from "./OlderVersion.module.scss";

type Draft = TAlterDraftResult | null | undefined;

/** 한 답에 담긴 글 문서들(먼저 만든 것부터). */
const docsOf = (draft: Draft): TAlterDocumentDraftResult[] => (isDocumentDraft(draft) ? [...(draft.earlier || []), draft] : []);
const nameOf = (title?: string) => (title || "").trim();

const revisedLater = (doc: TAlterDocumentDraftResult, later: ChatMessage[]): boolean => {
  const name = nameOf(doc.title);
  const isNext = (one: TAlterDocumentDraftResult) => nameOf(one.title) === name || nameOf(one.revises) === name;
  return Boolean(name) && later.some((msg) => msg.role === "assistant" && docsOf(msg.draft).some(isNext));
};

/** 이 답의 문서들을 고친 판(같은 이름이거나 이 이름을 고친 문서)이 뒤의 답에 모두 있는가. 이름이 없는 문서는 견주지 않는다. */
export const allRevisedLater = (draft: Draft, later: ChatMessage[]): boolean => {
  const docs = docsOf(draft);
  return docs.length > 0 && docs.every((doc) => revisedLater(doc, later));
};

/** 이 답 뒤의 말들. 한 답에 문서가 여럿이면 카드마다 따로 접으려고 카드까지 내려보낸다. 통째로 접힌 답에서는 비어 있다. */
const LaterContext = createContext<ChatMessage[]>([]);

const Folded = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className={style.older} data-older-version="">
    <summary>{i18n.t("alter:draft.olderVersion", { title })}</summary>
    {children}
  </details>
);

/** 함께 만든 문서 가운데 고친 판이 나온 카드 하나만 접는다. 형성평가만 고쳤는데 활동지까지 접혀 사라져 보였다(#2847 73~75묶음). */
export const OlderCard = ({ doc, children }: { doc: TAlterDocumentDraftResult; children: ReactNode }) =>
  revisedLater(doc, useContext(LaterContext)) ? <Folded title={nameOf(doc.title)}>{children}</Folded> : <>{children}</>;

/**
 * 고친 판이 나온 앞 문서 카드는 한 줄로 접는다. 고칠 때마다 같은 제목 카드가 그대로 쌓여 어느 것이 지금 문서인지 알 수 없었다
 * (#2847 33~36묶음). 앞 판이 다시 필요할 수 있어 지우지 않고 펼쳐 보게 한다.
 */
const OlderVersion = ({ draft, later, children }: { draft?: TAlterDraftResult | null; later: ChatMessage[]; children: ReactNode }) => {
  const whole = allRevisedLater(draft, later);
  const inside = <LaterContext.Provider value={whole ? [] : later}>{children}</LaterContext.Provider>;
  return whole ? <Folded title={docsOf(draft).map((doc) => nameOf(doc.title)).join(", ")}>{inside}</Folded> : inside;
};

export default OlderVersion;
