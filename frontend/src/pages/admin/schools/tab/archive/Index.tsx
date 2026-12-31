import i18n from "i18n";
import { formatDateWith } from "i18n/format";
import { useEffect, useState } from "react";

import Table from "components/tableV2/Table";
import Loading from "components/loading/Loading";

import { unflattenObject } from "functions/functions";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

import EditItemPopup from "./EditItemPopup";
import useOpenItemFromUrl from "./useOpenItemFromUrl";

import {
  TSchoolFormArchive, TSchoolFormArchiveItem,
  TDeletedSchoolFormArchive,
  AUTH_STUDENT_VALUES, AUTH_TEACHER_VALUES, AUTH_MANAGER_VALUES, AUTH_PARENT_VALUES,
  authOptions,
  authValueOf,
} from "types/schools";
import _ from "lodash";


type Props = { school: string };

type parsedItem = {
  label: string;
  dataType: "array" | "object" | "";
  authTeacher: string;
  authStudent: string;
  authParent?: string;
  authManager: string;
  sendToAi: boolean;
};

type parsedDeletedItem = parsedItem & {
  deletedAt: string;
};

function Archive(props: Props) {
  const { SchoolAPI } = useAPIv2();

  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [formArchive, setFormArchive] = useState<TSchoolFormArchive>();
  const [formArchiveParsed, setFormArchiveParsed] = useState<parsedItem[]>([]);

  const [deletedFormArchive, setDeletedFormArchive] =
    useState<TDeletedSchoolFormArchive>([]);
  const [deletedFormArchiveParsed, setDeletedFormArchiveParsed] = useState<
    parsedDeletedItem[]
  >([]);

  const [editItemPopupActive, setEditItemPopupActive] =
    useState<boolean>(false);
  const [itemIdx, setItemIdx] = useState<number>(0);

  // Alter 바로가기(?item=)로 들어오면 그 항목 편집 창을 바로 연다.
  useOpenItemFromUrl(formArchive, (idx) => {
    setItemIdx(idx);
    setEditItemPopupActive(true);
  });

  const updateFormArchive = async (e: parsedItem[]) => {
    try {
      const newFormArchive: TSchoolFormArchiveItem[] = [];

      if (e.length > formArchiveParsed.length) {
        if (e[e.length - 1].label === "") {
          setFormArchiveParsed([...formArchiveParsed]);
          return alert(i18n.t("admin:schools.archive.labelRequired"));
        }
      }
      for (let _parsedItem of e) {
        const parsedItem = unflattenObject(_parsedItem);
        newFormArchive.push({
          label: parsedItem.label,
          dataType: parsedItem.dataType !== "" ? parsedItem.dataType : "array",
          authTeacher: authValueOf(AUTH_TEACHER_VALUES, parsedItem.authTeacher),
          authStudent: authValueOf(AUTH_STUDENT_VALUES, parsedItem.authStudent),
          authParent: authValueOf(AUTH_PARENT_VALUES, parsedItem.authParent),
          authManager: authValueOf(AUTH_MANAGER_VALUES, parsedItem.authManager),
          keepFromAi: parsedItem.sendToAi === false,
          fields: parsedItem.fields ?? [],
        });
      }
      const { formArchive, deletedFormArchive } = await SchoolAPI.USchoolFormArchive({
        params: {
          _id: props.school,
        },
        data: {
          formArchive: newFormArchive,
        },
      });
      alert(i18n.t("admin:email.saved"));
      setFormArchive(formArchive); if (deletedFormArchive) setDeletedFormArchive(deletedFormArchive); // 지운 양식이 휴지통에 바로 보이게(#2567)
    } catch (err: any) {
      if (err?.response?.data?.message === "FORM_LABEL_IN_TRASH") {
        alert(
          i18n.t("admin:schools.archive.inTrash")
        );
      } else {
        ALERT_ERROR(err);
      }
      setIsLoading(true);
    }
  };

  const handleRestore = async (label: string) => {
    if (!window.confirm(i18n.t("admin:schools.archive.restoreConfirm", { label }))) {
      return;
    }
    try {
      const { formArchive, deletedFormArchive } =
        await SchoolAPI.RestoreFormArchive({
          params: {
            _id: props.school,
            label,
          },
        });
      setFormArchive(formArchive);
      setDeletedFormArchive(deletedFormArchive);
      alert(i18n.t("admin:schools.archive.restored"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handlePermanentDelete = async (label: string) => {
    if (
      !window.confirm(
        i18n.t("admin:schools.archive.purgeConfirm", { label })
      )
    ) {
      return;
    }
    try {
      const { deletedFormArchive } = await SchoolAPI.RemoveFormArchive({
        params: {
          _id: props.school,
          label,
        },
      });
      setDeletedFormArchive(deletedFormArchive);
      alert(i18n.t("admin:schools.archive.purged"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  useEffect(() => {
    if (isLoading && props.school) {
      SchoolAPI.RSchool({ params: { _id: props.school } })
        .then(({ school }) => {
          setFormArchive(school.formArchive);
          setDeletedFormArchive(school.deletedFormArchive || []);
        })
        .then(() => {
          setIsLoading(false);
        })
        .catch((err: any) => {
          alert("Failed to load data");
        });
    }
  }, [isLoading]);

  useEffect(() => {
    if (formArchive) {
      setFormArchiveParsed(
        formArchive.map((formArchiveItem) => {
          return {
            ...formArchiveItem,
            authTeacher: authValueOf(AUTH_TEACHER_VALUES, formArchiveItem.authTeacher), // 고르기 칸은 값(키)을 주고받는다. 없는 값은 「미설정」으로
            authStudent: authValueOf(AUTH_STUDENT_VALUES, formArchiveItem.authStudent),
            authParent: authValueOf(AUTH_PARENT_VALUES, formArchiveItem.authParent),
            authManager: authValueOf(AUTH_MANAGER_VALUES, formArchiveItem.authManager),
            sendToAi: !formArchiveItem.keepFromAi,
          };
        })
      );
    }
  }, [formArchive]);

  useEffect(() => {
    if (deletedFormArchive) {
      setDeletedFormArchiveParsed(
        deletedFormArchive.map((item) => {
          return {
            ...item,
            sendToAi: !item.keepFromAi,
            deletedAt: formatDateWith(item.deletedAt),
          };
        })
      );
    }
  }, [deletedFormArchive]);

  return !isLoading ? (
    <>
      <div>
        <Table
          type="object-array"
          data={formArchiveParsed}
          onChange={updateFormArchive}
          header={[
            {
              text: i18n.t("admin:schools.order"),
              fontSize: "12px",
              fontWeight: "600",
              type: "rowOrder",
              width: "52px",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:c.name"),
              key: "label",
              type: "text",
            },
            {
              text: i18n.t("admin:schools.archive.teacherPerm"),
              key: "authTeacher",
              fontSize: "12px",
              fontWeight: "600",
              textAlign: "center",
              width: "180px",
              type: "select",
              option: authOptions(AUTH_TEACHER_VALUES),
            },
            {
              text: i18n.t("admin:schools.archive.studentPerm"),
              key: "authStudent",
              fontSize: "12px",
              fontWeight: "600",
              textAlign: "center",
              width: "120px",
              type: "select",
              option: authOptions(AUTH_STUDENT_VALUES),
            },
            {
              text: i18n.t("admin:schools.archive.parentPerm"),
              key: "authParent",
              fontSize: "12px",
              fontWeight: "600",
              textAlign: "center",
              width: "120px",
              type: "select",
              option: authOptions(AUTH_PARENT_VALUES),
            },
            {
              text: i18n.t("admin:schools.archive.adminPerm"),
              key: "authManager",
              fontSize: "12px",
              fontWeight: "600",
              textAlign: "center",
              width: "120px",
              type: "select",
              option: authOptions(AUTH_MANAGER_VALUES),
            },
            {
              text: i18n.t("admin:schools.archive.sendToAi"),
              key: "sendToAi",
              fontSize: "12px",
              fontWeight: "600",
              textAlign: "center",
              width: "100px",
              type: "toggle",
              defaultOn: true,
            },
            {
              text: i18n.t("admin:schools.archive.dataType"),
              key: "dataType",
              fontSize: "12px",
              fontWeight: "600",
              type: "status",
              textAlign: "center",
              width: "120px",
              status: {
                object: {
                  text: i18n.t("admin:schools.archive.single"),
                  color: "#3a44b5",
                },
                array: {
                  text: i18n.t("admin:schools.archive.cumulative"),
                  color: "#c95636",
                },
              },
            },

            {
              text: i18n.t("admin:c.detail"),
              type: "button",
              fontSize: "12px",
              fontWeight: "600",
              textAlign: "center",
              btnStyle: {
                border: true,
                color: "green",
                padding: "4px",
                round: true,
              },
              onClick: (value: any) => {
                const itemIdx = _.findIndex(
                  formArchive,
                  (item) => item.label === value.label
                );
                if (itemIdx !== -1) {
                  setItemIdx(itemIdx);
                  setEditItemPopupActive(true);
                }
              },
              width: "80px",
            },
            {
              text: i18n.t("admin:c.edit"),
              type: "rowEdit",
              fontSize: "12px",
              fontWeight: "600",
              textAlign: "center",
              width: "80px",
            },
          ]}
        />
      </div>

      {deletedFormArchiveParsed.length > 0 && (
        <div style={{ marginTop: "48px" }}>
          <h4 style={{ marginBottom: "16px", color: "var(--accent-3)" }}>
            {i18n.t("admin:schools.archive.trash", { n: deletedFormArchiveParsed.length })}
          </h4>
          <Table
            type="object-array"
            data={deletedFormArchiveParsed}
            header={[
              {
                text: i18n.t("admin:c.name"),
                key: "label",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:schools.archive.deletedAt"),
                key: "deletedAt",
                type: "text",
                fontSize: "12px",
                fontWeight: "600",
                textAlign: "center",
                width: "120px",
              },
              {
                text: i18n.t("admin:schools.archive.dataType"),
                key: "dataType",
                fontSize: "12px",
                fontWeight: "600",
                type: "status",
                textAlign: "center",
                width: "120px",
                status: {
                  object: {
                    text: i18n.t("admin:schools.archive.single"),
                    color: "#3a44b5",
                  },
                  array: {
                    text: i18n.t("admin:schools.archive.cumulative"),
                    color: "#c95636",
                  },
                },
              },
              {
                text: i18n.t("admin:forms.restore"),
                type: "button",
                fontSize: "12px",
                fontWeight: "600",
                textAlign: "center",
                btnStyle: {
                  border: true,
                  color: "green",
                  padding: "4px",
                  round: true,
                },
                onClick: (value: any) => {
                  handleRestore(value.label);
                },
                width: "80px",
              },
              {
                text: i18n.t("admin:schools.archive.purge"),
                type: "button",
                fontSize: "12px",
                fontWeight: "600",
                textAlign: "center",
                btnStyle: {
                  border: true,
                  color: "red",
                  padding: "4px",
                  round: true,
                },
                onClick: (value: any) => {
                  handlePermanentDelete(value.label);
                },
                width: "100px",
              },
            ]}
          />
        </div>
      )}

      {editItemPopupActive && formArchive && (
        <EditItemPopup
          school={props.school}
          setPopupActive={setEditItemPopupActive}
          formArchive={formArchive}
          setFormArchive={setFormArchive}
          itemIdx={itemIdx}
        />
      )}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
}

export default Archive;
