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

type Props = {
  _id: string;
  formEvaluation: TFormEvaluation;
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  updateFormData: (seasonData: TSeason) => void;
  isLocked: boolean;
};

const Index = (props: Props) => {
  const { SeasonAPI } = useAPIv2();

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
              if (props.isLocked) return;
              setSelectedItemIdx(row.tableRowIndex - 1);
              setItemOptionPopupActive(true);
            },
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
    if (!props.isLocked) {
      header.push({
        text: i18n.t("admin:c.edit"),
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
    if (!props.isLocked) {
      header.push({
        text: i18n.t("admin:c.edit"),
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
      <Table
        type="object-array"
        data={!refresh ? formEvaluation : []}
        onChange={(e: any[]) => {
          if (props.isLocked) return;
          const formEvaluation: TFormEvaluation = e.map((_rawItem) => {
            const _item = unflattenObject(_rawItem);
            const item = {
              label: _item.label ?? "",
              type: _item.type !== "" ? _item.type : "input",
              options: _item.options ?? [],
              combineBy: _item.combineBy !== "" ? _item.combineBy : "term",
              authOption:
                _item.authOption !== "" ? _item.authOption : "editByTeacher",
              auth: {
                edit: {
                  student: false,
                  teacher: false,
                },
                view: {
                  student: false,
                  teacher: true,
                },
              },
            };
            switch (item.authOption) {
              case "editByStudent":
                item.auth.edit.student = true;
                item.auth.view.student = true;
                break;
              case "editByTeacher":
                item.auth.edit.teacher = true;
                break;
              case "editByTeacherAndStudentCanView":
                item.auth.edit.teacher = true;
                item.auth.view.student = true;
                break;
            }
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
              if (props.isLocked) return;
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
