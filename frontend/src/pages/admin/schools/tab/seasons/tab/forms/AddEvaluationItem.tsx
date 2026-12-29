import i18n from "i18n";
import { useState } from "react";
import Button from "components/button/Button";
import Input from "components/input/Input";
import Popup from "components/popup/Popup";
import Select from "components/select/Select";
import Textarea from "components/textarea/Textarea";
import { TFormEvaluation } from "types/seasons";
import { evaluationAuthOf } from "utils/evaluationForm";

type TItem = TFormEvaluation[number];

type Props = {
  onAdd: (item: TItem) => void;
  onClose: () => void;
};

/** 한 줄에 하나씩 쓴 선택지 */
const optionsOf = (text: string) =>
  Array.from(new Set(text.split("\n").map((line) => line.trim()).filter(Boolean)));

/** 이미 평가를 쓴 학기에 평가 항목 하나를 더한다 */
const AddEvaluationItem = ({ onAdd, onClose }: Props) => {
  const [label, setLabel] = useState("");
  const [type, setType] = useState<TItem["type"]>("input");
  const [authOption, setAuthOption] = useState<TItem["authOption"]>("editByTeacher");
  const [combineBy, setCombineBy] = useState<TItem["combineBy"]>("term");
  const [optionText, setOptionText] = useState("");

  const options = type === "select" ? optionsOf(optionText) : [];
  const ready = label.trim() !== "" && (type !== "select" || options.length > 0);

  return (
    <Popup
      title={i18n.t("admin:seasons.forms.addItemTitle")}
      setState={onClose}
      closeBtn
      contentScroll
      style={{ width: "420px", maxWidth: "100%" }}
      footer={
        <Button
          type="ghost"
          disabled={!ready}
          onClick={() =>
            onAdd({ label: label.trim(), type, options, combineBy, authOption, auth: evaluationAuthOf(authOption) })
          }
        >
          {i18n.t("admin:seasons.forms.add")}
        </Button>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <Input
          label={i18n.t("admin:seasons.forms.evalItem")}
          required
          value={label}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setLabel(e.target.value)}
        />
        <Select
          label={i18n.t("admin:schools.archive.type")}
          selectedValue={type}
          setValue={setType}
          options={[
            { text: i18n.t("admin:schools.archive.text"), value: "input" },
            { text: i18n.t("admin:schools.archive.number"), value: "input-number" },
            { text: i18n.t("admin:c.select"), value: "select" },
            { text: i18n.t("admin:schools.archive.file"), value: "file" },
          ]}
        />
        {type === "select" ? (
          <Textarea
            label={i18n.t("admin:seasons.forms.optionLines")}
            required
            rows={4}
            value={optionText}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setOptionText(e.target.value)}
          />
        ) : (
          <></>
        )}
        <Select
          label={i18n.t("admin:seasons.forms.evaluator")}
          selectedValue={authOption}
          setValue={setAuthOption}
          options={[
            { text: i18n.t("admin:ai.teacher"), value: "editByTeacher" },
            { text: i18n.t("admin:goals.student"), value: "editByStudent" },
            { text: i18n.t("admin:seasons.forms.teacherVisible"), value: "editByTeacherAndStudentCanView" },
          ]}
        />
        <Select
          label={i18n.t("admin:seasons.forms.unit")}
          selectedValue={combineBy}
          setValue={setCombineBy}
          options={[
            { text: i18n.t("admin:seasons.term"), value: "term" },
            { text: i18n.t("admin:seasons.year"), value: "year" },
          ]}
        />
      </div>
    </Popup>
  );
};

export default AddEvaluationItem;
