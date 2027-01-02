/** 「데이터」 칸의 내용: 직접 쓴 글과 자료 연결(기록·평가·발급 정보)을 이어 그린다. */
import _ from "lodash";
import React from "react";
import { isArchiveFileValue } from "../../functions/archiveImage";
import { parseIssueLocation, readIssueValue } from "../../functions/issueFields";
import { isStudentLocation } from "../../functions/studentFields";
import ArchiveImage from "./ArchiveImage";
import IssueValue from "./IssueValue";
import style from "./issueValue.module.scss";

type Props = {
  dataText?: any[];
  dbData?: any;
  /** 반복하는 표의 그 줄. 기록·평가는 이 줄에서 읽는다. */
  repeatRow?: any;
};

/** 바로 뒤에 서명이 오는 글인지 */
const beforeSign = (dataText: any[], index: number) =>
  typeof dataText[index] === "string" && /\S$/.test(dataText[index]) && parseIssueLocation(dataText[index + 1]?.location)?.sign !== undefined;

const ParsedDataText = ({ dataText, dbData, repeatRow }: Props) => (
  <>
    {dataText?.map((piece: any, index: number) => {
      if (typeof piece !== "object" || piece === null) {
        // 서명 앞의 끝 글자는 서명과 한 덩어리로 그린다.
        return <React.Fragment key={index}>{beforeSign(dataText, index) ? piece.slice(0, -1) : piece}</React.Fragment>;
      }
      if (piece.tag === "BR") return <br key={index} />;
      if (piece.tag !== "DATA") return null;

      // 발급 정보는 문서에 하나라 반복하는 줄 안에서도 문서의 값을 읽는다.
      const issue = readIssueValue(dbData, piece.location);
      if (issue) {
        const joined = beforeSign(dataText, index - 1);
        return (
          <span key={index} className={joined ? style.keep : undefined}>
            {joined && dataText[index - 1].slice(-1)}
            <IssueValue value={issue} afterText={joined} />
          </span>
        );
      }

      const path = piece.location.split("//");
      // 학생 정보도 문서에 하나다.
      const row = isStudentLocation(piece.location) ? undefined : repeatRow;
      const value = row ? row[path[path.length - 1]] : _.get(dbData, path, "");
      if (isArchiveFileValue(value)) {
        return <ArchiveImage key={index} file={value} location={piece.location} dbData={dbData} />;
      }
      return <React.Fragment key={index}>{row ? value : `${value ?? ""}`}</React.Fragment>;
    })}
  </>
);

export default ParsedDataText;
