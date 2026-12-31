import { useEffect, useRef } from "react";
import type { Location } from "react-router-dom";
import { docAsked, docTabAsked, type TDocTab } from "./docTabs";

type Props = {
  location: Location;
  /** 지금 고를 수 있는 양식(이 학생의 보관한 양식 포함) */
  forms: { _id: string }[];
  ready: boolean;
  /** 지금 보이는 양식 */
  shown?: string;
  onTab: (tab: TDocTab) => void;
  onStudent: (uid: string) => void;
  onForm: (id: string) => void;
};

/**
 * 알림이나 바로가기가 열라고 한 탭·학생·양식을 연다(#2368). 문서 화면을 보고 있을 때 눌러도 바뀐다.
 * 보관한 양식은 학생을 고른 뒤 발급본이 와야 고를 수 있으므로, 목록에 들어올 때 한 번만 연다.
 */
const useAskedDoc = ({ location, forms, ready, shown, onTab, onStudent, onForm }: Props) => {
  const opened = useRef<unknown>(null);
  const { form, student } = docAsked(location);

  useEffect(() => {
    const tab = docTabAsked(location);
    if (tab) onTab(tab);
    if (student) onStudent(student);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 알림을 누를 때마다 한 번
  }, [location]);

  const listed = !!form && forms.some((one) => one._id === form);
  useEffect(() => {
    if (!ready || !form || !listed || opened.current === location) return;
    opened.current = location;
    if (shown !== form) onForm(form);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, ready, listed]);
};

export default useAskedDoc;
