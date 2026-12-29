import i18n from "i18n";
import Select from "components/select/Select";
import style from "style/pages/docs/docs.module.scss";

type Props = {
  /** kept: 보관하거나 지운 양식(발급본만 본다) */
  forms: { _id: string; title: string; kept?: boolean }[];
  selected?: string;
  onSelect: (id: string) => void;
};

/** 볼 문서 양식을 고르는 칸 */
export default function DocFormPick({ forms, selected, onSelect }: Props) {
  return (
    <div className={style.formPick} role="group" aria-label={i18n.t("pages:docs.form")}>
      <Select
        style={{ borderRadius: "8px" }}
        selectedValue={selected}
        options={forms.map((form) => ({ text: form.kept ? i18n.t("pages:docs.keptForm", { title: form.title }) : form.title, value: form._id }))}
        onChange={(id: string) => onSelect(id)}
      />
    </div>
  );
}
