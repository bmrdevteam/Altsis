/**
 * 활동 만들기 화면(AltFormBuilder)이 활동을 읽고 저장하는 곳. 보통은 서버의 보드 활동이다.
 * 템플릿의 사본을 고칠 때는 서버에 활동이 없으므로, 부르는 쪽이 본문을 주고 고친 본문을 받는다.
 * 그때는 보드에 묶인 것(공개, 기간, 사람, 파일 첨부)이 화면에 나오지 않는다 — 템플릿에 담기지 않는다.
 */
import { createContext, MutableRefObject, ReactNode, useContext } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { TAltForm } from "types/altForm";

export type TFormBody = Pick<TAltForm, "title" | "description" | "fields" | "rubrics" | "approvalGroups" | "settings" | "output">;

export type TFormSource = {
  form: TFormBody;
  /** 고친 본문을 받는다. false면 저장하지 않은 것으로 남는다 */
  save: (form: TFormBody) => Promise<boolean>;
  /** 저장 단추. 부르는 쪽의 위쪽 줄(bar)에 그린다 */
  saveButton: (props: { onClick: () => void; disabled: boolean }) => ReactNode;
  bar: HTMLElement | null;
  /** 저장하지 않은 고침이 있는지. 화면이 적고, 부르는 쪽의 뒤로 가기가 읽는다 */
  dirty: MutableRefObject<boolean>;
};

export const FormSource = createContext<TFormSource | null>(null);
/** 사본에는 서버의 번호가 없다 */
export const COPY_FORM_ID = "copy";

export const useFormSource = () => {
  const { AltFormAPI, PostAPI, FileAPI, BoardAPI } = useAPIv2();
  const source = useContext(FormSource);
  if (!source) return { AltFormAPI, PostAPI, FileAPI, BoardAPI, source };
  return {
    AltFormAPI: {
      ...AltFormAPI,
      RAltForm: async () => ({ form: { ...source.form, _id: COPY_FORM_ID, isDraft: true } as TAltForm }),
      UAltForm: ({ data }: { data: any }) => source.save(data),
    },
    BoardAPI: { ...BoardAPI, RBoardMemberList: async () => ({ users: [] }) },
    PostAPI,
    FileAPI,
    source,
  };
};

/** 템플릿에 담기지 않아 사본에서는 보이지 않는 설정 */
const BOARD_ONLY: readonly string[] = ["period", "approval", "access"];
export const settingsShown = <T extends string>(sections: readonly T[], source: TFormSource | null): T[] =>
  sections.filter((name) => !source || !BOARD_ONLY.includes(name));
