/**
 * @file Seasons Page Tab Item - Form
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
import { useState, useEffect } from "react";

// components
import Button from "components/button/Button";
import Table from "components/tableV2/Table";

import style from "style/pages/admin/schools.module.scss";

type Props = {
  seasonData: any;
};

const Form = (props: Props) => {
  const [formTimetable, setFormTimetable] = useState<any>();
  const [formSyllabus, setFormSyllabus] = useState<any>();
  const [formEvaluation, setFormEvaluation] = useState<any[]>([]);

  useEffect(() => {
    setFormSyllabus(props.seasonData?.formSyllabus || {});
    setFormTimetable(props.seasonData?.formTimetable || {});
    setFormEvaluation(props.seasonData?.formEvaluation || []);
    return () => {};
  }, []);

  return (
    <>
      <>
        <div className={style.form} style={{ marginTop: "24px" }}>
          <div className={style.item}>
            <div className={style.title}>{i18n.t("owner:season.form.timetable")}</div>

            <Button type="ghost" disabled>
              {formTimetable?.title ?? i18n.t("owner:none")}
            </Button>
          </div>
          <div className={style.item}>
            <div className={style.title}>{i18n.t("owner:season.form.syllabus")}</div>
            <Button type="ghost" disabled>
              {formSyllabus?.title ?? i18n.t("owner:none")}
            </Button>
          </div>
        </div>

        <div className={style.form} style={{ marginTop: "24px" }}>
          <div className={style.item}>
            <div
              className={style.title}
              style={{
                textAlign: "left",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              {i18n.t("owner:season.form.evaluation")}
            </div>

            <Table
              type="object-array"
              data={formEvaluation ?? []}
              header={[
                {
                  type: "text",
                  text: i18n.t("owner:season.form.item"),
                  key: "label",
                },
                {
                  text: i18n.t("owner:season.form.type"),
                  key: "type",
                  fontSize: "12px",
                  fontWeight: "600",
                  type: "status",
                  status: {
                    input: {
                      text: i18n.t("owner:season.form.text"),
                      color: "#B33F00",
                    },
                    "input-number": {
                      text: i18n.t("owner:season.form.number"),
                      color: "#00B3AD",
                    },
                    select: {
                      text: i18n.t("owner:season.form.select"),
                      color: "#8657ff",
                    },
                    file: {
                      text: i18n.t("owner:season.form.file"),
                      color: "#2352A8",
                    },
                  },
                  width: "80px",
                  textAlign: "center",
                },
                {
                  text: i18n.t("owner:season.form.evaluator"),
                  key: "authOption",
                  fontSize: "12px",
                  fontWeight: "600",
                  type: "status",
                  status: {
                    editByTeacher: {
                      text: i18n.t("owner:role.teacher"),
                      color: "red",
                    },
                    editByStudent: {
                      text: i18n.t("owner:role.student"),
                      color: "blue",
                    },
                    editByTeacherAndStudentCanView: {
                      text: i18n.t("owner:season.form.teacherStudentView"),
                      color: "purple",
                    },
                  },
                  width: "180px",
                  textAlign: "center",
                },
                {
                  text: i18n.t("owner:season.form.unit"),
                  key: "combineBy",
                  fontSize: "12px",
                  fontWeight: "600",
                  type: "status",
                  status: {
                    term: {
                      text: i18n.t("owner:col.term"),
                      color: "green",
                    },
                    year: {
                      text: i18n.t("owner:col.year"),
                      color: "gray",
                    },
                  },
                  width: "100px",
                  textAlign: "center",
                },
              ]}
            />
          </div>
        </div>
      </>
    </>
  );
};

export default Form;
