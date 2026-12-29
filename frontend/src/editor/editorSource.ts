/**
 * 양식 편집기가 양식을 읽고 저장하는 곳. 보통은 서버의 양식이다.
 * 템플릿의 사본을 고칠 때는 서버에 양식이 없으므로, 부르는 쪽이 본문을 주고 고친 본문을 받는다.
 * 그때는 양식 설정(열람 권한, 복제, 보관)이 없고, 뒤로 가기와 저장 단추를 부르는 쪽이 정한다.
 */
import { createContext, ReactNode, useContext } from "react";
import useAPIv2 from "hooks/useAPIv2";

export type TEditorForm = { type: string; title: string; data: any[] };

export type TEditorSource = {
  form: TEditorForm;
  /** 고친 본문을 받는다. false면 저장하지 않은 것으로 남는다 */
  save: (form: TEditorForm) => Promise<boolean>;
  onBack: () => void;
  saveButton: (props: { onClick: () => void; disabled: boolean }) => ReactNode;
};

export const EditorSource = createContext<TEditorSource | null>(null);

export const useEditorSource = () => {
  const { FormAPI } = useAPIv2();
  const source = useContext(EditorSource);
  if (!source) return { FormAPI, source };
  return {
    FormAPI: {
      RForm: async () => ({ form: source.form }),
      UForm: ({ data }: { data: Pick<TEditorForm, "title" | "data"> }) => source.save({ ...source.form, ...data }),
    },
    source,
  };
};
