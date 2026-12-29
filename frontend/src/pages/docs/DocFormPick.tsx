import i18n from "i18n";
import Select from "components/select/Select";
import style from "style/pages/docs/docs.module.scss";

type Props = {
  forms: { _id: string; title: string }[];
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
        options={forms.map((form) => ({ text: form.title, value: form._id }))}
        onChange={(id: string) => onSelect(id)}
      />
    </div>
  );
}
