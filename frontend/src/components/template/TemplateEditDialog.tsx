/**
 * @file 「템플릿 수정」 창(#2818): 작성자가 자기 템플릿의 이름·설명·분류·공유 범위를 고치고, 「내용 바꾸기」로 본문을 다시 담는다.
 * 고르기 창(TemplatePicker)이 작성자에게만 연다(서버가 준 can.edit). 보드 활동 화면과 양식 관리 화면이 함께 쓴다.
 * 「내용 바꾸기」를 켜면 부르는 쪽이 준 고르기(contentChoice: 활동·양식 하나, 꾸러미는 담을 것들)가 보이고,
 * 저장하면 본문이 통째로 바뀌며 버전이 하나 오른다. 켜지 않으면 본문은 그대로다.
 * 「아카데미」·「전체」로 보이는 채로 고치면 서버가 이름 검사(#2801)를 한다: 찾은 것이 있으면 보여 주고, 다시 누르면 그대로 저장한다.
 */
import {
  FormEvent,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  TTemplate,
  TTemplateContent,
  TTemplateScope,
} from "types/template";
import NameCheckList, { useNameCheck } from "./NameCheck";
import ShareChoice from "./ShareChoice";
import TemplateFields, {
  hasCategory,
  TTemplateFields,
} from "./TemplateFields";
import style from "./template.module.scss";

type Props = {
  template: TTemplate;
  /** 「내용 바꾸기」에서 다시 담을 것을 고르는 자리. 주지 않으면 내용은 바꿀 수 없다 */
  contentChoice?: (
    onChange: (content: TTemplateContent | null) => void,
  ) => ReactNode;
  onSaved: (template: TTemplate) => void;
  onClose: () => void;
};

const TemplateEditDialog = ({
  template,
  contentChoice,
  onSaved,
  onClose,
}: Props) => {
  const { t } = useTranslation("common");
  const TemplateAPI = useTemplateAPI();
  const [fields, setFields] = useState<TTemplateFields>({
    title: template.title,
    description: template.description ?? "",
    category: template.category ?? "etc",
  });
  const [scope, setScope] = useState<TTemplateScope>(template.scope);
  const [replacing, setReplacing] = useState(false);
  const [content, setContent] = useState<TTemplateContent | null>(null);
  const nameCheck = useNameCheck();
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  // 보내는 내용이 바뀌면 앞서 찾은 이름 검사 결과는 맞지 않는다
  const resetNameCheck = nameCheck.reset;
  useEffect(
    () => resetNameCheck(),
    [fields, scope, replacing, content, resetNameCheck],
  );

  const ready = !!fields.title.trim() && (!replacing || !!content);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    try {
      const saved = await nameCheck.send((acceptNameCheck) =>
        TemplateAPI.UTemplate({
          params: { _id: template._id },
          data: {
            title: fields.title.trim(),
            description: fields.description,
            ...(hasCategory(template.kind) ? { category: fields.category } : {}),
            scope,
            ...(replacing && content ? content : {}),
            acceptNameCheck,
          },
        }),
      );
      if (saved) onSaved(saved.template);
      else if (alive.current) setSaving(false);
    } catch (err) {
      ALERT_ERROR(err);
      if (alive.current) setSaving(false);
    }
  };

  return (
    <Popup
      title={t("template.editTitle")}
      setState={(open: boolean) => {
        if (!open && !saving) onClose();
      }}
      closeBtn={!saving}
      style={{ maxWidth: "520px", width: "100%" }}
    >
      <form className={`${style.saveForm} ${style.packForm}`} onSubmit={save}>
        <div className={style.saveBar}>
          <button
            type="submit"
            className={style.primaryBtn}
            disabled={saving || !ready}
          >
            {saving
              ? t("template.saving")
              : nameCheck.found
                ? t("template.nameCheck.proceed")
                : t("template.save")}
          </button>
        </div>
        <div className={style.editFields}>
          <TemplateFields kind={template.kind} value={fields} onChange={setFields} />
          <ShareChoice value={scope} onChange={setScope} />
          {nameCheck.found && <NameCheckList check={nameCheck.found} />}
          {contentChoice && (
            <label className={style.packChoice}>
              <input
                type="checkbox"
                checked={replacing}
                onChange={(e) => {
                  setReplacing(e.target.checked);
                  setContent(null);
                }}
              />
              {t("template.replaceContent")}
            </label>
          )}
          {contentChoice && replacing && contentChoice(setContent)}
        </div>
      </form>
    </Popup>
  );
};

export default TemplateEditDialog;
