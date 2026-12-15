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
import { freeImportTitle, readImportedForm } from "utils/formImport";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

type Props = {};

const FORM_TYPE_CHIPS = [
  { type: "timetable", label: "시간표" },
  { type: "syllabus", label: "강의계획서" },
  { type: "print", label: "출력" },
];

/**
 * admin form page
 * @param props
 * @returns {JSX.Element} Forms Page
 */

const Forms = (props: Props) => {
  const location = useLocation();
  const [formList, setFormList] = useState([]);
  const search = useSearch(formList);
  const { FormAPI } = useAPIv2();
  const { currentUser } = useAuth();
  const isModernStyle = useTheme().designStyle === "modern";
  const canManageForm = hasAnySchoolManagerRole(currentUser);
  const hashLabel = decodeURI(location.hash).replace("#", "");
  const listFormType =
    hashLabel === "강의계획서"
      ? "syllabus"
      : hashLabel === "출력"
        ? "print"
        : "timetable";

  useRegisterAlterForm({
    enabled: canManageForm,
    formType: listFormType,
    label: "양식 목록",
    getForm: () => ({
      formId: "",
      title: "",
      formType: listFormType,
      blocks: [], list: formList, tab: hashLabel || "시간표", shown: search.result(),
    }),
  });

  const [jsonData, setJsonData] = useState(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const [view, setView] = useState<"list" | "grid">("list");

  const [addFormPopupActive, setAddFormPopupActive] = useState<boolean>(false);
  const [permissionPopupActive, setPermissionPopupActive] = useState<boolean>(false);
  const [permissionForm, setPermissionForm] = useState<any>(null);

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
          alert("JSON 파일을 읽지 못했습니다. 양식 목록의 「다운로드」로 받은 파일을 올려 주세요.");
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
            `같은 이름의 양식 「${read.form.title}」이 이미 있습니다. 기존 양식은 그대로 두고 「${title}」으로 새로 만들까요?`
          )
        ) {
          return;
        }
        try {
          await FormAPI.CForm({
            data: { title, type: read.form.type, data: read.form.data },
          });
          alert(`「${title}」 양식을 만들었습니다.`);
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
                      복사하기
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
                      보관하기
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
                      다운로드
                    </div>
                    {data.type === "print" && (
                      <div
                        className={style.menu_item}
                        onClick={() => {
                          setPermissionForm(data);
                          setPermissionPopupActive(true);
                        }}
                      >
                        권한 설정
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={style.menu}>
                    <div
                      className={style.menu_item}
                      onClick={() => {
                        FormAPI.DForm({ params: { _id: data._id } })
                          .then(() => {
                            alert(SUCCESS_MESSAGE);
                            getForms();
                          })
                          .catch((err) => {
                            ALERT_ERROR(err);
                          });
                      }}
                    >
                      삭제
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
                      복원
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
                      다운로드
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
              title="새 양식"
              onClick={() => {
                setAddFormPopupActive(true);
                setInputFormTitle("");
                setSelectFormType(
                  decodeURI(location.hash).replace("#", "") === "시간표"
                    ? "timetable"
                    : decodeURI(location.hash).replace("#", "") === "강의계획서"
                    ? "syllabus"
                    : decodeURI(location.hash).replace("#", "") === "출력"
                    ? "print"
                    : "other"
                );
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
                : "양식 관리"}
            </div>
            <div className={style.heroTitle}>양식</div>
            <div className={style.heroMeta}>
              {FORM_TYPE_CHIPS.map(({ type, label }) => (
                <span key={type} className={style.heroChip}>
                  {label}{" "}
                  {
                    formList.filter(
                      (f: any) => !f.archived && f.type === type
                    ).length
                  }
                </span>
              ))}
              <span className={style.heroChip}>
                보관됨 {formList.filter((f: any) => f.archived).length}
              </span>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", gap: "24px" }}>
            <div style={{ flex: "1 1 0" }}>
              <div className={style.title}>양식</div>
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
            placeholder={"제목으로 검색"}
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
          <div className={style.btns}>
            <div
              className={`${style.btn} ${view === "grid" && style.active}`}
              title="격자로 보기"
              onClick={() => {
                setView("grid");
              }}
            >
              <Svg type="grid" width="20px" height="20px" />
            </div>
            <div
              className={`${style.btn} ${view === "list" && style.active}`}
              title="목록으로 보기"
              onClick={() => {
                setView("list");
              }}
            >
              <Svg type="list" width="26px" height="26px" />
            </div>
            <div
              className={style.btn}
              title="JSON 파일로 양식 올리기"
              onClick={(e: any) => {
                handleProfileUploadButtonClick(e);
              }}
            >
              <Svg type="upload" width="26px" height="26px" />
            </div>
            <div
              className={style.btn}
              title="새 양식"
              onClick={() => {
                setAddFormPopupActive(true);
                setInputFormTitle("");
                setSelectFormType(
                  decodeURI(location.hash).replace("#", "") === "시간표"
                    ? "timetable"
                    : decodeURI(location.hash).replace("#", "") === "강의계획서"
                    ? "syllabus"
                    : decodeURI(location.hash).replace("#", "") === "출력"
                    ? "print"
                    : "other"
                );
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
          items={{
              시간표: (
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
                          text: "제목", 
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                          }},
                        { 
                          type: "text", 
                          key: "userName", 
                          text: "작성자",
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "copy",
                          text: "복사",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "archive",
                          text: "보관",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "json",
                          text: "다운로드",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                      ]}
                    />
                  )}
                </div>
              ),
              강의계획서: (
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
                          text: "제목", 
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                        }},
                        { 
                          type: "text", 
                          key: "userName", 
                          text: "작성자",
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "copy",
                          text: "복사",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "archive",
                          text: "보관",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "json",
                          text: "다운로드",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                      ]}
                    />
                  )}
                </div>
              ),

              출력: (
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
                          text: "제목",
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                        }},
                        {
                          type: "text",
                          key: "userName",
                          text: "작성자",
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "permission",
                          text: "권한",
                          onClick: (e: any) => {
                            setPermissionForm(e);
                            setPermissionPopupActive(true);
                          },
                          width: "80px",
                          textAlign: "center",
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "copy",
                          text: "복사",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "archive",
                          text: "보관",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "json",
                          text: "다운로드",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                      ]}
                    />
                  )}
                </div>
              ),
              전체: (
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
                          text: "제목", 
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                        }},
                        { 
                          type: "text", 
                          key: "userName", 
                          text: "작성자",
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "copy",
                          text: "복사",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "archive",
                          text: "보관",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "json",
                          text: "다운로드",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                      ]}
                    />
                  )}
                </div>
              ),
              보관됨: (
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
                          text: "제목", 
                          minWidth: "160px",
                          onClick: (e: any) => {
                            navigate(e._id);
                        }},
                        { 
                          type: "text", 
                          key: "userName", 
                          text: "작성자",
                          minWidth: "72px",
                          textAlign: "center",
                        },
                        {
                          type: "button",
                          key: "delete",
                          text: "삭제",
                          onClick: (e: any) => {
                            FormAPI.DForm({ params: { _id: e._id } })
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "archive",
                          text: "복원",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                        {
                          type: "button",
                          key: "json",
                          text: "다운로드",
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
                          btnStyle: {
                            border: true,
                            color: "black",
                            padding: "4px",
                            round: true,
                          },
                        },
                      ]}
                    />
                  )}
                </div>
              ),
            }}
          />
      </div>
      {addFormPopupActive && (
        <Popup
          setState={setAddFormPopupActive}
          title="양식 추가"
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
              추가
            </Button>
          }
        >
          <div
            style={{
              marginTop: "12px",
            }}
          >
            <Input
              label="제목"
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
              시간표
            </div>
            <div
              className={`${style.form} ${
                selectFormType === "syllabus" && style.active
              }`}
              onClick={() => {
                setSelectFormType("syllabus");
              }}
            >
              강의계획서
            </div>
            <div
              className={`${style.form} ${
                selectFormType === "print" && style.active
              }`}
              onClick={() => {
                setSelectFormType("print");
              }}
            >
              출력
            </div>
          </div>
        </Popup>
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
