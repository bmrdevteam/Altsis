import i18n from "i18n";
import { useEffect, useRef, useState } from "react";

import Popup from "components/popup/Popup";
import Table, { TTableHeader } from "components/tableV2/Table";

import { unflattenObject } from "functions/functions";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TSchoolFormArchive } from "types/schools";
import _ from "lodash";
import MaxBytesCell, { toMaxBytes } from "./MaxBytesCell";

type Props = {
  school: string;
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  formArchive: TSchoolFormArchive;
  setFormArchive: React.Dispatch<
    React.SetStateAction<TSchoolFormArchive | undefined>
  >;
  itemIdx: number;
};

function Index(props: Props) {
  const { SchoolAPI } = useAPIv2();

  const [formArchiveItemFields, setFormArchiveItemFields] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [editFieldsPopupActive, setEditFieldsPopupActive] =
    useState<boolean>(false);
  const [fieldIdx, setFieldIdx] = useState<number>(0);

  // 저장은 차례로 하고, 앞 저장이 끝나기 전에 바꾼 것도 마지막으로 보낸 칸들(sentRef) 위에 얹는다.
  // 최대 byte 칸을 나오며 곧바로 합산을 눌러도 앞의 값이 뒤 저장에 덮이지 않는다.
  const sentRef = useRef<any[]>([]);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const updateItemFields = (e: any[]) => {
    const limits = new Map(sentRef.current.map((field) => [field.label, field.maxBytes]));
    const next = e.map((field) => (limits.has(field.label) ? { ...field, maxBytes: limits.get(field.label) } : field));
    return saveItemFields(next);
  };
  const saveItemFields = (next: any[]) => {
    sentRef.current = next;
    queueRef.current = queueRef.current.then(() => sendItemFields(next));
    return queueRef.current;
  };

  const sendItemFields = async (e: any[]) => {
    try {
      if (e.length > formArchiveItemFields.length) {
        if (e[e.length - 1].label === "") {
          setIsLoading(true);
          return alert(i18n.t("admin:schools.archive.labelRequired"));
        }
      }
      const newFormArchive = _.cloneDeep(props.formArchive);
      newFormArchive[props.itemIdx].fields = e
        .map((o: any) => unflattenObject(o))
        .map((field: any) => {
          if (field.type === "") field.type = undefined;
          if (field.total === "") field.total = false;
          if (field.runningTotal === "") field.runningTotal = false;
          // 글 칸만 길이를 막는다. 유형을 바꾸면 있던 값도 지운다.
          field.maxBytes = (field.type ?? "input") === "input" ? toMaxBytes(field.maxBytes) : undefined;
          return field;
        });

      const { formArchive } = await SchoolAPI.USchoolFormArchive({
        params: {
          _id: props.school,
        },
        data: { formArchive: newFormArchive },
      });
      alert(SUCCESS_MESSAGE);
      props.setFormArchive(formArchive);
      setFormArchiveItemFields(formArchive[props.itemIdx].fields);
    } catch (err) {
      ALERT_ERROR(err);
      setIsLoading(true);
    }
  };

  const updateItemFieldOptions = async (options: any[]) => {
    try {
      const newFormArchive = _.cloneDeep(props.formArchive);
      newFormArchive[props.itemIdx].fields[fieldIdx].options = options;

      const { formArchive } = await SchoolAPI.USchoolFormArchive({
        params: {
          _id: props.school,
        },
        data: { formArchive: newFormArchive },
      });
      alert(SUCCESS_MESSAGE);
      props.setFormArchive(formArchive);
      setFormArchiveItemFields(formArchive[props.itemIdx].fields);
    } catch (err) {
      ALERT_ERROR(err);
      setIsLoading(true);
    }
  };
  useEffect(() => {
    if (isLoading) {
      setFormArchiveItemFields(props.formArchive[props.itemIdx].fields);
      sentRef.current = props.formArchive[props.itemIdx].fields;
      setIsLoading(false);
    }
  }, [isLoading]);

  const isArray = props.formArchive[props.itemIdx].dataType === "array";
  const small = { fontSize: "12px", fontWeight: "600", width: "80px", textAlign: "center" } as const;
  const types: TTableHeader["status"] = {
    input: { text: i18n.t("admin:schools.archive.text"), color: "#B33F00" },
    ...(isArray
      ? {
          select: {
            text: i18n.t("admin:schools.archive.select"),
            color: "#8657ff",
            onClick: (row: any) => {
              const idx = _.findIndex(formArchiveItemFields, (field) => field.label === row.label);
              if (idx !== -1) {
                setFieldIdx(idx);
                setEditFieldsPopupActive(true);
              }
            },
          },
          "input-number": { text: i18n.t("admin:schools.archive.number"), color: "#00B3AD" },
        }
      : {}),
    file: { text: i18n.t("admin:schools.archive.file"), color: isArray ? "#5B6BB5" : "#8657ff" },
    "file-image": { text: i18n.t("admin:schools.archive.photo"), color: isArray ? "#2F7D4F" : "#00B3AD" },
  };
  const saveMaxBytes = (label: string, maxBytes: number | undefined) =>
    saveItemFields(sentRef.current.map((field) => (field.label === label ? { ...field, maxBytes } : field)));

  const sums: TTableHeader[] = [
    { text: i18n.t("admin:schools.archive.total"), key: "total", textAlign: "center", width: "80px", type: "toggle" },
    { text: i18n.t("admin:schools.archive.runningTotal"), key: "runningTotal", textAlign: "center", width: "80px", type: "toggle" },
  ];
  const header: TTableHeader[] = [
    { ...small, text: i18n.t("admin:schools.order"), type: "rowOrder" },
    { text: i18n.t("admin:schools.archive.field"), key: "label", type: "text" },
    { ...small, text: i18n.t("admin:schools.archive.type"), key: "type", type: "status", status: types },
    {
      text: i18n.t("admin:schools.archive.maxBytes"),
      key: "maxBytes",
      type: "text",
      width: "110px",
      textAlign: "center",
      render: (value: number | undefined, row: any) =>
        (row.type || "input") === "input" ? (
          <MaxBytesCell name={row.label} value={value} onSave={(next) => void saveMaxBytes(row.label, next)} />
        ) : null,
    },
    ...(isArray ? sums : []),
    { ...small, text: i18n.t("admin:c.delete"), type: "rowEdit" },
  ];

  return (
    <>
      <Popup
        closeBtn
        contentScroll
        style={{ width: "800px" }}
        setState={props.setPopupActive}
        title={`${props.formArchive[props.itemIdx].label}`}
      >
        <Table
          type="object-array"
          data={!isLoading ? formArchiveItemFields : []}
          onChange={updateItemFields}
          header={header}
        />
      </Popup>
      {editFieldsPopupActive && (
        <Popup
          contentScroll
          style={{ width: "600px", borderRadius: "4px" }}
          closeBtn
          setState={setEditFieldsPopupActive}
          title={`${formArchiveItemFields[fieldIdx].label}`}
        >
          <Table
            type="string-array"
            data={
              !isLoading ? formArchiveItemFields[fieldIdx].options ?? [] : []
            }
            onChange={(e) => {
              const _data: string[] = e.map((o) => o["0"]);
              updateItemFieldOptions(_data);
            }}
            header={[
              {
                text: i18n.t("admin:schools.order"),
                fontSize: "12px",
                fontWeight: "600",
                type: "rowOrder",
                width: "80px",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:schools.archive.option"),
                key: "0",
                type: "text",
              },
              {
                text: i18n.t("admin:c.delete"),
                fontSize: "12px",
                fontWeight: "600",
                type: "rowEdit",
                width: "80px",
                textAlign: "center",
              },
            ]}
          />
        </Popup>
      )}
    </>
  );
}

export default Index;
