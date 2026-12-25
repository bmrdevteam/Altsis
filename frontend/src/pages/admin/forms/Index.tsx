/**
 * @file Form Index Page
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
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
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 * NOTES
 *
 * @version 1.0
 *
 */
import i18n from "i18n";
import React, { useEffect, useState, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "style/pages/admin/forms.module.scss";

// hooks
import useSearch from "hooks/useSearch";

import Button from "components/button/Button";
import Input from "components/input/Input";
import NavigationLinks from "components/navigationLinks/NavigationLinks";
import Popup from "components/popup/Popup";
import Select from "components/select/Select";
import Skeleton from "components/skeleton/Skeleton";
import Tab from "components/tab/Tab";
import Table from "components/tableV2/Table";
import {
  dateFormat,
  flattenObject,
  objectDownloadAsCSV,
  objectDownloadAsJson,
  unflattenObject,
} from "functions/functions";

import { useTheme } from "contexts/themeContext";
import { useAuth } from "contexts/authContext";
import { hasAnySchoolManagerRole } from "utils/schoolManager";
import Svg from "assets/svg/Svg";
import useOutsideClick from "hooks/useOutsideClick";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterForm from "hooks/useRegisterAlterForm";
import FormPermissionPopup from "./FormPermissionPopup";
import FormIssuePopup from "./FormIssuePopup";
import { sourceFormOf } from "./sourceForm";
import FormTemplatePicker from "./FormTemplatePicker";
import TemplateSaveDialog from "components/template/TemplateSaveDialog";
import { formTabHashOfKind, formTemplateKindOfTab, isFormTemplateKind, TFormTemplateKind } from "./formTemplates";
import { FORM_LIST_ALTER_LABEL, FORM_TAB_HASH, formTabAlterName, formTabOfHash, newFormTypeOf } from "./formTabs";

import { freeImportTitle, readImportedForm } from "utils/formImport";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

/** 표 안 작은 테두리 단추 모양(여러 열이 같이 쓴다) */
const OUTLINE_BTN = { border: true, color: "black", padding: "4px", round: true };

type Props = {};

const FORM_TYPE_CHIPS = ["timetable", "syllabus", "print"] as const;

/**
 * admin form page
 * @param props
 * @returns {JSX.Element} Forms Page
 */

const Forms = (props: Props) => {
  const location = useLocation();
  const [formList, setFormList] = useState<any[]>([]);
  const search = useSearch(formList);
  const { FormAPI } = useAPIv2();
  const { currentUser } = useAuth();
  const isModernStyle = useTheme().designStyle === "modern";
  const canManageForm = hasAnySchoolManagerRole(currentUser);
  const tabKey = formTabOfHash(location.hash);
  const listFormType =
    tabKey === "syllabus" || tabKey === "print" ? tabKey : "timetable";

  useRegisterAlterForm({
    enabled: canManageForm,
    formType: listFormType,
    label: FORM_LIST_ALTER_LABEL,
    getForm: () => ({
      formId: "",
      title: "",
      formType: listFormType,
      blocks: [], list: formList, tab: formTabAlterName(location.hash), shown: search.result(),
    }),
  });

  const [jsonData, setJsonData] = useState(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const [view, setView] = useState<"list" | "grid">("list");

  const [addFormPopupActive, setAddFormPopupActive] = useState<boolean>(false);
  const [permissionPopupActive, setPermissionPopupActive] = useState<boolean>(false);
  const [permissionForm, setPermissionForm] = useState<any>(null);
  const [issueForm, setIssueForm] = useState<any>(null);
  // 템플릿(#2787): 고르기 창과, 「템플릿으로 저장」할 양식. 학교 관리자에게만 보인다.
  const [templatePickerOpen, setTemplatePickerOpen] = useState<boolean>(false);
  const [templateSource, setTemplateSource] = useState<any>(null);

  const [inputFormTitle, setInputFormTitle] = useState<string>("");
  const [selectFormType, setSelectFormType] = useState<
    "timetable" | "syllabus" | "print" | "other"
  >("timetable");
  const navigate = useAppNavigate();

  // Alter가 확인 카드로 양식을 보관·복원·복사·고치면(refresh "forms") 목록을 다시 읽는다(#1260).
  useEffect(() => {
    getForms();
    return onAlterRefresh("forms", () => void getForms());
  }, []);

  /** 표의 줄 단추 「템플릿 저장」. 학교 관리자가 아니면 열을 두지 않는다. */
  const templateColumns: any[] = canManageForm
    ? [{ type: "button", key: "template", text: i18n.t("admin:forms.tplSave"), onClick: (e: any) => setTemplateSource(sourceFormOf(formList, e) ?? null), width: "100px", textAlign: "center", btnStyle: OUTLINE_BTN }]
    : [];

  /** 템플릿을 적용해 양식이 생긴 뒤: 창을 닫고 목록을 다시 읽어 그 종류의 탭을 보여 준다. */
  const onTemplateApplied = (form: { title?: string }, kind: TFormTemplateKind) => {
    setTemplatePickerOpen(false);
    getForms();
    if (tabKey !== "all" && tabKey !== kind) navigate(formTabHashOfKind(kind));
    alert(i18n.t("admin:forms.importDone", { title: form.title || "" }));
  };

  /**
   * upload json data
   * @returns upload json data & create form
   */
  
  const handleProfileUploadButtonClick = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (fileInput.current) fileInput.current.click();
  };

  const handleFileChange = (e:any) => {
    const file = e.target.files[0];
    if (file) {
      // 파일이 선택되었을 때 처리
      const reader = new FileReader();

      // 파일 읽기가 완료되었을 때
      reader.onload = async (e: any) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(e.target.result);
        } catch {
          alert(i18n.t("admin:forms.badJson"));
          setJsonData(null);
          return;
        }
        // 저장이 끝난 뒤에만 성공을 알린다. 양식이 아닌 파일·이름 겹침도 말없이 넘기지 않는다(#740).
        const read = readImportedForm(parsed);
        if (!read.form) {
          alert(read.error);
          return;
        }
        const forms = (await getForms()) || formList;
        const title = freeImportTitle(read.form.title, read.form.type, forms);
        if (
          title !== read.form.title &&
          !window.confirm(
            i18n.t("admin:forms.importDup", { old: read.form.title, title })
          )
        ) {
          return;
        }
        try {
          await FormAPI.CForm({
            data: { title, type: read.form.type, data: read.form.data },
          });
          alert(i18n.t("admin:forms.importDone", { title }));
          getForms();
        } catch (err) {
          ALERT_ERROR(err);
        }
      };

      // 파일 읽기 오류 처리
      reader.onerror = (err) => {
        ALERT_ERROR(err);
        setJsonData(null);
      };

      // 파일 읽기 시작
      reader.readAsText(file);
    }
  };

  /**
   * fetches the form list from the database
   * @async
   * @returns {Array} list of forms
   */
  async function getForms() {
    try {
      const { forms } = await FormAPI.RForms({});
      setFormList(forms.reverse());
      return forms;
    } catch (err) {
      ALERT_ERROR(err);
    }
  }

  /** 양식 지우기: 되돌릴 수 없으니 이름을 보이고 한 번 묻는다(#2487, 목록·격자 보기가 같이 쓴다). */
  const removeForm = (form: { _id: string; title?: string }) => {
    if (!window.confirm(i18n.t("admin:forms.deleteConfirm", { title: form.title || i18n.t("admin:forms.thisForm") }))) return;
    FormAPI.DForm({ params: { _id: form._id } })
      .then(() => {
        alert(SUCCESS_MESSAGE);
        getForms();
      })
      .catch((err) => ALERT_ERROR(err));
  };

  /**
   * adds a new form to the database
   * @async
   * @return null
   */
  async function addForm() {
    try {
      if (selectFormType === "other") return;
      await FormAPI.CForm({
        data: {
          title: inputFormTitle,
          type: selectFormType,
          data: [],
        },
      });
      alert(SUCCESS_MESSAGE);
      getForms();
      setAddFormPopupActive(false);
    } catch (err) {
      ALERT_ERROR(err);
      setAddFormPopupActive(false);
    }
  }

  /**
   * form item container
   * @param {any} data
   * @returns {JSX.Element} form item element
   */
  const FormItem = ({ data }: { data: any }): JSX.Element => {

    const navigate = useAppNavigate();
    const outsideclick = useOutsideClick();

    let fileColor;
    switch (data.type) {
      case "timetable":
        fileColor = "rgb(128, 128, 255)";
        break;
      case "evaluation":
        fileColor = "rgb(84, 255, 128)";
        break;
      case "syllabus":
        fileColor = "rgb(255, 128, 128)";
        break;
      case "print":
        fileColor = "rgb(255, 212, 94)";
        break;
      default:
        fileColor = "rgb(200, 200, 200)";
        break;
    }

    return (
      <>
        <div className={style.item} title={data.title}>
          <div
            className={style.icon}
            onClick={() => {
              navigate(data._id);
            }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 315 415"
              width={"64px"}
              height={"64px"}
            >
              <path
                style={{
                  strokeMiterlimit: 10,
                  strokeWidth: "10px",
                  fillOpacity: 0.2,
                  fill: fileColor,
                  stroke: fileColor,
                }}
                d="M394.55,450h-300V50h200l100,100Z"
                transform="translate(-89.55 -45)"
              />
            </svg>
            <div
              className={style.type}
              style={{ color: fileColor }}
            >{`.${data.type.substring(0, 4)}`}</div>
          </div>
          <div className={style.info}>
            <span
              className={style.title}
              onClick={() => {
                navigate(data._id);
              }}
            >
              {data.title}
            </span>
            <span
              className={style.more}
              ref={outsideclick.RefObject}
              onClick={() => {
                outsideclick.setActive(true);
              }}
              style={{zIndex: "2"}}
            >
              <Svg type={"verticalDots"} />
              {outsideclick.active &&
                (!data.archived ? (
                  <div className={style.menu}>
                    <div
                      className={style.menu_item}
                      onClick={() => {
                        FormAPI.CCopyForm({
                          params: { _id: data._id },
                        })
                          .then(() => {
                            alert(SUCCESS_MESSAGE);
                            getForms();
                          })
                          .catch((err) => {
                            ALERT_ERROR(err);
                          });
                      }}
                    >
                      {i18n.t("admin:forms.copyIt")}
                    </div>
                    <div
                      className={style.menu_item}
                      onClick={() => {
                        FormAPI.UArchiveForm({ params: { _id: data._id } })
                          .then(() => {
                            alert(SUCCESS_MESSAGE);
                            getForms();
                          })
                          .catch((err) => {
                            ALERT_ERROR(err);
                          });
                      }}
                    >
                      {i18n.t("admin:forms.archiveIt")}
                    </div>
                    <div
                      className={style.menu_item}
                      onClick={async() =>{
                          try {
                            const { form } = await FormAPI.RForm({ params: { _id: data._id } });
                            objectDownloadAsJson(form);
                            alert(SUCCESS_MESSAGE);
                          } catch (err) {
                            ALERT_ERROR(err);
                          }}
                      }
                    >
                      {i18n.t("admin:forms.download")}
                    </div>
                    {canManageForm && isFormTemplateKind(data.type) && (
                      <div className={style.menu_item} onClick={() => setTemplateSource(data)}>
                        {i18n.t("common:template.saveTitle")}
                      </div>
                    )}
                    {data.type === "print" && (
                      <div
                        className={style.menu_item}
                        onClick={() => {
                          setPermissionForm(data);
                          setPermissionPopupActive(true);
                        }}
                      >
                        {i18n.t("admin:forms.permission")}
                      </div>
                    )}
                    {data.type === "print" && (
                      <div className={style.menu_item} onClick={() => setIssueForm(data)}>
                        {i18n.t("admin:forms.issue")}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={style.menu}>
                    <div
                      className={style.menu_item}
                      onClick={() => removeForm(data)}
                    >
                      {i18n.t("admin:c.delete")}
                    </div>
                    <div
                      className={style.menu_item}
                      onClick={() => {
                        FormAPI.URestoreForm({
                          params: { _id: data._id },
                        })
                          .then(() => {
                            alert(SUCCESS_MESSAGE);
                            getForms();
                          })
                          .catch((err) => {
                            ALERT_ERROR(err);
                          });
                      }}
                    >
                      {i18n.t("admin:forms.restore")}
                    </div>
                    <div
                      className={style.menu_item}
                      onClick={async() =>{                             
                          try {
                            const { form } = await FormAPI.RForm({ params: { _id: data._id } });
                            objectDownloadAsJson(form);
                            alert(SUCCESS_MESSAGE);
                          } catch (err) {
                            ALERT_ERROR(err);
                          }}
                      }
                    >
                      {i18n.t("admin:forms.download")}
                    </div>
                  </div>
                ))}
            </span>
          </div>
        </div>
      </>
    );
  };

  /**
   *
   * @param {any[]} data
   * @returns {JSX.Element} a grid of form items
   */
  const FormItems = ({ type }: { type?: string }) => {
    return (
      <div className={style.content}>
        <div className={style.items}>
          {/* map from the back end */}
          {type !== "archived" && (
            <div
              className={`${style.item} ${style.addItem}`}
              title={i18n.t("admin:forms.new")}
              onClick={() => {
                setAddFormPopupActive(true);
                setInputFormTitle("");
                setSelectFormType(newFormTypeOf(tabKey));
              }}
              // style={{ height: "160px" }}
            >
              <div className={style.icon} style={{ height: "100%" }}>
                <Svg type="plus" width="32px" height="32px" />
              </div>
            </div>
          )}
          {search
            .result()
            .filter((value: any) => {
              if (type === undefined && !value.archived) {
                return true;
              }
              if (type === "archived") {
                return value.archived === true;
              }
              return !value.archived && value.type === type;
            })
            .map((value: any, index: number) => {
              return <FormItem key={index} data={value} />;
            })}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className={style.section}>
        {isModernStyle ? (
          <div className={style.hero}>
            <div className={style.heroEyebrow}>
              {currentUser
                ? `${currentUser.academyName} / ${currentUser.academyId}`
                : i18n.t("admin:forms.manage")}
            </div>
            <div className={style.heroTitle}>{i18n.t("admin:forms.title")}</div>
            <div className={style.heroMeta}>
              {FORM_TYPE_CHIPS.map((type) => (
                <span key={type} className={style.heroChip}>
                  {i18n.t(`admin:forms.type.${type}` as const)}{" "}
                  {
                    formList.filter(
                      (f: any) => !f.archived && f.type === type
                    ).length
                  }
                </span>
              ))}
              <span className={style.heroChip}>
                {i18n.t("admin:forms.archivedCount", { n: formList.filter((f: any) => f.archived).length })}
              </span>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", gap: "24px" }}>
            <div style={{ flex: "1 1 0" }}>
              <div className={style.title}>{i18n.t("admin:forms.title")}</div>
              <div className={style.description}>
                {currentUser !== undefined ? (
                  `${currentUser.academyName} / ${currentUser.academyId}`
                ) : (
                  <Skeleton height="22px" width="20%" />
                )}
              </div>
            </div>
          </div>
        )}
        {/* 에디터 상단바 - 검색 및 뷰 컨트롤 */}
        <div
          className={style.search}
          style={{ margin: "24px 0", display: "flex" }}
        >
          <Input
            placeholder={i18n.t("admin:forms.searchTitle")}
            defaultValue={
              search.filters.filter((val) => val.id === "search")[0]?.value
            }
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              search.addFilterItem({
                id: "search",
                key: "title",
                operator: "=",
                value: e.target.value,
              });
            }}
          />
          {canManageForm && (
            <Button type="ghost" className={style.templateBtn} onClick={() => setTemplatePickerOpen(true)}>
              {i18n.t("common:template.title")}
            </Button>
          )}
          <div className={style.btns}>
            <div
              className={`${style.btn} ${view === "grid" && style.active}`}
              title={i18n.t("admin:forms.gridView")}
              onClick={() => {
                setView("grid");
              }}
            >
              <Svg type="grid" width="20px" height="20px" />
            </div>
            <div
              className={`${style.btn} ${view === "list" && style.active}`}
              title={i18n.t("admin:forms.listView")}
              onClick={() => {
                setView("list");
              }}
            >
              <Svg type="list" width="26px" height="26px" />
            </div>
            <div
              className={style.btn}
              title={i18n.t("admin:forms.uploadJson")}
              onClick={(e: any) => {
                handleProfileUploadButtonClick(e);
              }}
            >
              <Svg type="upload" width="26px" height="26px" />
            </div>
            <div
              className={style.btn}
              title={i18n.t("admin:forms.new")}
              onClick={() => {
                setAddFormPopupActive(true);
                setInputFormTitle("");
                setSelectFormType(newFormTypeOf(tabKey));
              }}
            >
              <Svg type="plus" width="20px" height="20px" />
            </div>
            <input
              type="file"
              ref={fileInput}
              style={{ display: "none" }}
              onChange={(e: any) => {
                handleFileChange(e);
                e.target.value = "";
              }}
            />
          </div>
        </div>
        <Tab
          align={"flex-start"}
          items={[
              { key: FORM_TAB_HASH.timetable, label: i18n.t("admin:forms.type.timetable"), element: (
                <div style={{ marginTop: "24px" }}>
                  {view === "grid" ? (
                    <FormItems type={"timetable"} />
                  ) : (
                    <Table
                      type="object-array"
                      data={search.result().filter((value: any) => {
                        return value.type === "timetable" && !value.archived;
                      })}
                      header={[
                        {
                          text: "No",
                          type: "text",
                          key: "tableRowIndex",
                          width: "48px",
                          textAlign: "center",
                        },
                        { 
                          type: "text", 
                          key: "title", 
                          text: i18n.t("admin:c.title"), 
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                          }},
                        { 
                          type: "text", 
                          key: "userName", 
                          text: i18n.t("admin:forms.author"),
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "copy",
                          text: i18n.t("admin:forms.copy"),
                          onClick: (e: any) => {
                            FormAPI.CCopyForm({
                              params: { _id: e._id },
                            })
                              .then(() => {
                                alert(SUCCESS_MESSAGE);
                                getForms();
                              })
                              .catch((err) => {
                                ALERT_ERROR(err);
                              });
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        ...templateColumns,
                        {
                          type: "button",
                          key: "archive",
                          text: i18n.t("admin:forms.archive"),
                          onClick: (e: any) => {
                            FormAPI.UArchiveForm({ params: { _id: e._id } })
                              .then(() => {
                                alert(SUCCESS_MESSAGE);
                                getForms();
                              })
                              .catch((err) => {
                                ALERT_ERROR(err);
                              });
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        {
                          type: "button",
                          key: "json",
                          text: i18n.t("admin:forms.download"),
                          onClick: async(e: any) => {                              
                              try {
                                const { form } = await FormAPI.RForm({ params: { _id: e._id } });
                                objectDownloadAsJson(form);
                                alert(SUCCESS_MESSAGE);
                              } catch (err) {
                                ALERT_ERROR(err);
                              }
                          },
                          width: "100px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                      ]}
                    />
                  )}
                </div>
              ) },
              { key: FORM_TAB_HASH.syllabus, label: i18n.t("admin:forms.type.syllabus"), element: (
                <div style={{ marginTop: "24px" }}>
                  {view === "grid" ? (
                    <FormItems type={"syllabus"} />
                  ) : (
                    <Table
                      type="object-array"
                      data={search.result().filter((value: any) => {
                        return value.type === "syllabus" && !value.archived;
                      })}
                      header={[
                        {
                          text: "No",
                          type: "text",
                          key: "tableRowIndex",
                          width: "48px",
                          textAlign: "center",
                        },
                        { 
                          type: "text", 
                          key: "title", 
                          text: i18n.t("admin:c.title"), 
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                        }},
                        { 
                          type: "text", 
                          key: "userName", 
                          text: i18n.t("admin:forms.author"),
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "copy",
                          text: i18n.t("admin:forms.copy"),
                          onClick: (e: any) => {
                            FormAPI.CCopyForm({
                              params: { _id: e._id },
                            })
                              .then(() => {
                                alert(SUCCESS_MESSAGE);
                                getForms();
                              })
                              .catch((err) => {
                                ALERT_ERROR(err);
                              });
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        ...templateColumns,
                        {
                          type: "button",
                          key: "archive",
                          text: i18n.t("admin:forms.archive"),
                          onClick: (e: any) => {
                            FormAPI.UArchiveForm({ params: { _id: e._id } })
                              .then(() => {
                                alert(SUCCESS_MESSAGE);
                                getForms();
                              })
                              .catch((err) => {
                                ALERT_ERROR(err);
                              });
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        {
                          type: "button",
                          key: "json",
                          text: i18n.t("admin:forms.download"),
                          onClick: async(e: any) => {                              
                              try {
                                const { form } = await FormAPI.RForm({ params: { _id: e._id } });
                                objectDownloadAsJson(form);
                                alert(SUCCESS_MESSAGE);
                              } catch (err) {
                                ALERT_ERROR(err);
                              }
                          },
                          width: "100px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                      ]}
                    />
                  )}
                </div>
              ) },

              { key: FORM_TAB_HASH.print, label: i18n.t("admin:forms.type.print"), element: (
                <div style={{ marginTop: "24px" }}>
                  {view === "grid" ? (
                    <FormItems type={"print"} />
                  ) : (
                    <Table
                      type="object-array"
                      data={search
                        .result()
                        .filter(
                          (value: any) =>
                            value.type === "print" && !value.archived
                        )}
                      header={[
                        {
                          text: "No",
                          type: "text",
                          key: "tableRowIndex",
                          width: "48px",
                          textAlign: "center",
                        },
                        {
                          type: "text",
                          key: "title",
                          text: i18n.t("admin:c.title"),
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                        }},
                        {
                          type: "text",
                          key: "userName",
                          text: i18n.t("admin:forms.author"),
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "permission",
                          text: i18n.t("admin:forms.perm"),
                          onClick: (e: any) => {
                            // 표가 넘기는 줄은 펼친 모양이라 원래 양식을 찾아 넘긴다(./sourceForm.ts)
                            const source = sourceFormOf(formList, e);
                            if (!source) return;
                            setPermissionForm(source);
                            setPermissionPopupActive(true);
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        {
                          type: "button",
                          key: "issue",
                          text: i18n.t("admin:forms.issued"),
                          onClick: (e: any) => setIssueForm(sourceFormOf(formList, e) ?? null),
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        {
                          type: "button",
                          key: "copy",
                          text: i18n.t("admin:forms.copy"),
                          onClick: (e: any) => {
                            FormAPI.CCopyForm({
                              params: { _id: e._id },
                            })
                              .then(() => {
                                alert(SUCCESS_MESSAGE);
                                getForms();
                              })
                              .catch((err) => {
                                ALERT_ERROR(err);
                              });
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        ...templateColumns,
                        {
                          type: "button",
                          key: "archive",
                          text: i18n.t("admin:forms.archive"),
                          onClick: (e: any) => {
                            FormAPI.UArchiveForm({ params: { _id: e._id } })
                              .then(() => {
                                alert(SUCCESS_MESSAGE);
                                getForms();
                              })
                              .catch((err) => {
                                ALERT_ERROR(err);
                              });
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        {
                          type: "button",
                          key: "json",
                          text: i18n.t("admin:forms.download"),
                          onClick: async(e: any) => {
                              try {
                                const { form } = await FormAPI.RForm({ params: { _id: e._id } });
                                objectDownloadAsJson(form);
                                alert(SUCCESS_MESSAGE);
                              } catch (err) {
                                ALERT_ERROR(err);
                              }
                          },
                          width: "100px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                      ]}
                    />
                  )}
                </div>
              ) },
              { key: FORM_TAB_HASH.all, label: i18n.t("admin:forms.tab.all"), element: (
                <div style={{ marginTop: "24px" }}>
                  {view === "grid" ? (
                    <FormItems />
                  ) : (
                    <Table
                      type="object-array"
                      data={search.result().filter((value: any) => {
                        return !value.archived;
                      })}
                      header={[
                        {
                          text: "No",
                          type: "text",
                          key: "tableRowIndex",
                          width: "48px",
                          textAlign: "center",
                        },
                        { 
                          type: "text", 
                          key: "title", 
                          text: i18n.t("admin:c.title"), 
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                        }},
                        { 
                          type: "text", 
                          key: "userName", 
                          text: i18n.t("admin:forms.author"),
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "copy",
                          text: i18n.t("admin:forms.copy"),
                          onClick: (e: any) => {
                            FormAPI.CCopyForm({
                              params: { _id: e._id },
                            })
                              .then(() => {
                                alert(SUCCESS_MESSAGE);
                                getForms();
                              })
                              .catch((err) => {
                                ALERT_ERROR(err);
                              });
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        ...templateColumns,
                        {
                          type: "button",
                          key: "archive",
                          text: i18n.t("admin:forms.archive"),
                          onClick: (e: any) => {
                            FormAPI.UArchiveForm({ params: { _id: e._id } })
                              .then(() => {
                                alert(SUCCESS_MESSAGE);
                                getForms();
                              })
                              .catch((err) => {
                                ALERT_ERROR(err);
                              });
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        {
                          type: "button",
                          key: "json",
                          text: i18n.t("admin:forms.download"),
                          onClick: async(e: any) => {                              
                              try {
                                const { form } = await FormAPI.RForm({ params: { _id: e._id } });
                                objectDownloadAsJson(form);
                                alert(SUCCESS_MESSAGE);
                              } catch (err) {
                                ALERT_ERROR(err);
                              }
                          },
                          width: "100px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                      ]}
                    />
                  )}
                </div>
              ) },
              { key: FORM_TAB_HASH.archived, label: i18n.t("admin:forms.tab.archived"), element: (
                <div style={{ marginTop: "24px" }}>
                  {view === "grid" ? (
                    <FormItems type={"archived"} />
                  ) : (
                    <Table
                      type="object-array"
                      data={search.result().filter((value: any) => {
                        return value.archived === true;
                      })}
                      header={[
                        {
                          text: "No",
                          type: "text",
                          key: "tableRowIndex",
                          width: "48px",
                          textAlign: "center",
                        },
                        { 
                          type: "text", 
                          key: "title", 
                          text: i18n.t("admin:c.title"), 
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                        }},
                        { 
                          type: "text", 
                          key: "userName", 
                          text: i18n.t("admin:forms.author"),
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "delete",
                          text: i18n.t("admin:c.delete"),
                          onClick: (e: any) => removeForm(e),
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        {
                          type: "button",
                          key: "archive",
                          text: i18n.t("admin:forms.restore"),
                          onClick: (e: any) => {
                            FormAPI.URestoreForm({
                              params: { _id: e._id },
                            })
                              .then(() => {
                                alert(SUCCESS_MESSAGE);
                                getForms();
                              })
                              .catch((err) => {
                                ALERT_ERROR(err);
                              });
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                        {
                          type: "button",
                          key: "json",
                          text: i18n.t("admin:forms.download"),
                          onClick: async(e: any) => {                              
                              try {
                                const { form } = await FormAPI.RForm({ params: { _id: e._id } });
                                objectDownloadAsJson(form);
                                alert(SUCCESS_MESSAGE);
                              } catch (err) {
                                ALERT_ERROR(err);
                              }
                          },
                          width: "100px",
                          textAlign: "center",
                          btnStyle: OUTLINE_BTN,
                        },
                      ]}
                    />
                  )}
                </div>
              ) },
            ]}
          />
      </div>
      {addFormPopupActive && (
        <Popup
          setState={setAddFormPopupActive}
          title={i18n.t("admin:forms.add")}
          footer={
            <Button
              disabled={inputFormTitle === ""}
              disableOnclick
              onClick={() => {
                addForm().catch((err) => {
                });
                setAddFormPopupActive(false);
              }}
            >
              {i18n.t("admin:forms.addBtn")}
            </Button>
          }
        >
          <div
            style={{
              marginTop: "12px",
            }}
          >
            <Input
              label={i18n.t("admin:c.title")}
              required
              onChange={(e: any) => {
                setInputFormTitle(e.target.value);
              }}
            />
          </div>

          <div className={style.select_form}>
            <div
              className={`${style.form} ${
                selectFormType === "timetable" && style.active
              }`}
              onClick={() => {
                setSelectFormType("timetable");
              }}
            >
              {i18n.t("admin:forms.type.timetable")}
            </div>
            <div
              className={`${style.form} ${
                selectFormType === "syllabus" && style.active
              }`}
              onClick={() => {
                setSelectFormType("syllabus");
              }}
            >
              {i18n.t("admin:forms.type.syllabus")}
            </div>
            <div
              className={`${style.form} ${
                selectFormType === "print" && style.active
              }`}
              onClick={() => {
                setSelectFormType("print");
              }}
            >
              {i18n.t("admin:forms.type.print")}
            </div>
          </div>
        </Popup>
      )}
      {canManageForm && templatePickerOpen && (
        <FormTemplatePicker
          initialKind={formTemplateKindOfTab(tabKey)}
          loadForms={getForms}
          onApplied={onTemplateApplied}
          onClose={() => setTemplatePickerOpen(false)}
        />
      )}
      {canManageForm && templateSource && (
        <TemplateSaveDialog
          kind={templateSource.type}
          sourceId={templateSource._id}
          defaultTitle={templateSource.title || ""}
          onSaved={() => {
            setTemplateSource(null);
            alert(i18n.t("admin:forms.tplSaved"));
          }}
          onClose={() => setTemplateSource(null)}
        />
      )}
      {issueForm && (
        <FormIssuePopup
          form={issueForm}
          setState={(open) => !open && setIssueForm(null)}
          onUpdate={() => getForms()}
        />
      )}
      {permissionPopupActive && permissionForm && (
        <FormPermissionPopup
          form={permissionForm}
          setState={setPermissionPopupActive}
          onUpdate={() => getForms()}
        />
      )}
    </>
  );
};

export default Forms;
