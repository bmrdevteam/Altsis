/**
 * @file Seasons Page Tab Item - Form - EditEvaluationTable
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */
import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import useApi from "hooks/useApi";

// components
import Button from "components/button/Button";
import Table from "components/tableV2/Table";

import style from "style/pages/admin/schools.module.scss";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TFormEvaluation, TSeason } from "types/seasons";
import { TTableHeader } from "components/tableV2/Table";
import Popup from "components/popup/Popup";
import { unflattenObject } from "functions/functions";
import { evaluationAuthOf } from "utils/evaluationForm";
import AddEvaluationItem from "./AddEvaluationItem";

type Props = {
  _id: string;
  formEvaluation: TFormEvaluation;
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  updateFormData: (seasonData: TSeason) => void;
  /** 값을 쓴 항목의 이름. 하나라도 있으면 표에서 바로 고치지 않고, 쓴 항목은 고치거나 지울 수 없다. */
  writtenLabels: string[];
  /** 쓴 항목이 있어도 새 항목을 더할 수 있는 서버인지 */
  canAdd: boolean;
};

const Index = (props: Props) => {
  const { SeasonAPI } = useAPIv2();
  const isLocked = props.writtenLabels.length > 0;
  const isWritten = (label: string) => props.writtenLabels.includes(label);
  const [adding, setAdding] = useState<boolean>(false);

  const [refresh, setRefresh] = useState<boolean>(false);

  const [formEvaluation, setFormEvaluation] = useState<TFormEvaluation>(
    props.formEvaluation
  );

  const [selectedItemIdx, setSelectedItemIdx] = useState<number>(-1);
  const [ItemOptionPopupActive, setItemOptionPopupActive] =
    useState<boolean>(false);

  const updateHandler = async (formEvaluation: TFormEvaluation) => {
    try {
      const { season } = await SeasonAPI.USeasonFormEvaluation({
        params: { _id: props._id },
        data: { formEvaluation },
      });
      alert(SUCCESS_MESSAGE);
      props.updateFormData(season);
      setFormEvaluation(season.formEvaluation);
    } catch (err) {
      ALERT_ERROR(err);
      setRefresh(true);
    }
  };

  const removeItem = (label: string) => {
    if (!window.confirm(i18n.t("admin:seasons.forms.removeItemConfirm", { label }))) return;
    updateHandler(formEvaluation.filter((item) => item.label !== label));
  };

  const getHeader = () => {
    const header: TTableHeader[] = [
      {
        type: "text",
        text: i18n.t("admin:seasons.forms.evalItem"),
        key: "label",
      },
      {
        text: i18n.t("admin:schools.archive.type"),
        key: "type",
        fontSize: "12px",
        fontWeight: "600",
        type: "status",
        status: {
          input: {
            text: i18n.t("admin:schools.archive.text"),
            color: "#B33F00",
          },
          "input-number": {
            text: i18n.t("admin:schools.archive.number"),
            color: "#00B3AD",
          },
          select: {
            text: i18n.t("admin:schools.archive.select"),
            color: "#8657ff",
            onClick: (row: any) => {
              if (isWritten(row.label)) return;
              setSelectedItemIdx(row.tableRowIndex - 1);
              setItemOptionPopupActive(true);
            },
          },
          file: {
            text: i18n.t("admin:schools.archive.file"),
            color: "#2352A8",
          },
        },
        width: "80px",
        textAlign: "center",
      },
      {
        text: i18n.t("admin:seasons.forms.evaluator"),
        key: "authOption",
        fontSize: "12px",
        fontWeight: "600",
        type: "status",
        status: {
          editByTeacher: {
            text: i18n.t("admin:ai.teacher"),
            color: "red",
          },
          editByStudent: {
            text: i18n.t("admin:goals.student"),
            color: "blue",
          },
          editByTeacherAndStudentCanView: {
            text: i18n.t("admin:seasons.forms.teacherVisible"),
            color: "purple",
          },
        },
        width: "180px",
        textAlign: "center",
      },
      {
        text: i18n.t("admin:seasons.forms.unit"),
        key: "combineBy",
        fontSize: "12px",
        fontWeight: "600",
        type: "status",
        status: {
          term: {
            text: i18n.t("admin:seasons.term"),
            color: "green",
          },
          year: {
            text: i18n.t("admin:seasons.year"),
            color: "gray",
          },
        },
        width: "100px",
        textAlign: "center",
      },
    ];
    if (isLocked && props.canAdd) {
      header.push({
        text: "",
        key: "label",
        type: "text",
        textAlign: "center",
        width: "80px",
        render: (label: string) =>
          isWritten(label) ? null : (
            <Button type="ghost" onClick={() => removeItem(label)}>
              {i18n.t("admin:c.delete")}
            </Button>
          ),
      });
    }
    if (!isLocked) {
      header.push({
        text: i18n.t("admin:c.delete"),
        type: "rowEdit",
        fontSize: "12px",
        fontWeight: "600",
        textAlign: "center",
        width: "80px",
      });
    }
    return header;
  };

  const getOptionHeader = () => {
    const header: TTableHeader[] = [
      {
        type: "text",
        key: "0",
        text: i18n.t("admin:schools.archive.option"),
      },
    ];
    if (!isWritten(formEvaluation[selectedItemIdx]?.label)) {
      header.push({
        text: i18n.t("admin:c.delete"),
        type: "rowEdit",
        fontSize: "12px",
        fontWeight: "600",
        textAlign: "center",
        width: "80px",
      });
    }
    return header;
  };

  useEffect(() => {
    if (refresh) {
      setFormEvaluation(props.formEvaluation);
      setRefresh(false);
    }

    return () => {};
  }, [refresh]);

  return (
    <>
      {isLocked && props.canAdd && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "8px" }}>
          <Button type="ghost" onClick={() => setAdding(true)}>
            {i18n.t("admin:seasons.forms.addItem")}
          </Button>
        </div>
      )}
      {adding && (
        <AddEvaluationItem
          onClose={() => setAdding(false)}
          onAdd={(item) => {
            setAdding(false);
            updateHandler([...formEvaluation, item]);
          }}
        />
      )}
      <Table
        type="object-array"
        data={!refresh ? formEvaluation : []}
        onChange={(e: any[]) => {
          if (isLocked) return;
          const formEvaluation: TFormEvaluation = e.map((_rawItem) => {
            const _item = unflattenObject(_rawItem);
            const authOption =
              _item.authOption !== "" ? _item.authOption : "editByTeacher";
            const item = {
              label: _item.label ?? "",
              type: _item.type !== "" ? _item.type : "input",
              options: _item.options ?? [],
              combineBy: _item.combineBy !== "" ? _item.combineBy : "term",
              authOption,
              auth: evaluationAuthOf(authOption),
            };
            return item;
          });
          updateHandler(formEvaluation);
        }}
        header={getHeader()}
      />
      {ItemOptionPopupActive && selectedItemIdx !== -1 && (
        <Popup
          title={i18n.t("admin:seasons.forms.optionTitle", { label: formEvaluation[selectedItemIdx].label })}
          setState={() => {
            setSelectedItemIdx(-1);
            setItemOptionPopupActive(false);
          }}
          closeBtn
          contentScroll
        >
          <Table
            type="string-array"
            data={!refresh ? formEvaluation[selectedItemIdx].options : []}
            header={getOptionHeader()}
            onChange={(e) => {
              if (isWritten(formEvaluation[selectedItemIdx].label)) return;
              formEvaluation[selectedItemIdx].options = e.map((row) =>
                row["0"]?.trim()
              );
              updateHandler(formEvaluation);
            }}
          />
        </Popup>
      )}
    </>
  );
};

export default Index;
