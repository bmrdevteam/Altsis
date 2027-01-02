/**
 * 담당 교사가 수업을 여는 「승인」 단추. 승인해야 학생의 수강 신청 목록에 나온다.
 * 전에는 상태 칸을 눌러 뜬 창에서 「미승인」 글자를 다시 눌러야만 승인할 수 있었다.
 */
import i18n from "i18n";
import { useState } from "react";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

type Props = {
  syllabus: { _id: string; teachers?: { _id: string; confirmed?: boolean }[] };
  userId?: string;
  onConfirmed: () => void;
};

const ConfirmCourseButton = ({ syllabus, userId, onConfirmed }: Props) => {
  const { SyllabusAPI } = useAPIv2();
  const [busy, setBusy] = useState(false);
  const mine = syllabus.teachers?.find((teacher) => teacher._id === userId);
  if (!mine || mine.confirmed) return null;

  const confirm = () => {
    setBusy(true);
    SyllabusAPI.UConfirmSyllabus({ params: { _id: syllabus._id } })
      .then(onConfirmed)
      .catch(ALERT_ERROR)
      .finally(() => setBusy(false));
  };

  return (
    <Button type="solid" disabled={busy} style={{ borderRadius: "4px", height: "32px" }} onClick={confirm}>
      {i18n.t("courses:c.confirm")}
    </Button>
  );
};

export default ConfirmCourseButton;
