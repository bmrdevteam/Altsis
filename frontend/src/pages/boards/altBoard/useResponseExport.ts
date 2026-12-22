/**
 * 내 응답 하나를 파일로 내보낸다(#2386). 다른 학원의 Altsis에서 「불러오기」로 다시 넣을 수 있다.
 * 파일 모양은 responseFile.ts가 정한다.
 */
import useAPIv2 from "hooks/useAPIv2";
import { buildResponseFile, responseFileName } from "./responseFile";

const saveTextFile = (name: string, text: string) => {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export default function useResponseExport() {
  const { AltFormAPI, AltSheetRowAPI } = useAPIv2();

  /** 응답과 그 양식을 받아 파일로 내려받는다. 권한은 두 조회 API가 본다. */
  const exportResponse = async (rowId: string, formId: string) => {
    const [{ row }, { form }] = await Promise.all([
      AltSheetRowAPI.RAltSheetRow({ params: { _id: rowId } }),
      AltFormAPI.RAltForm({ params: { _id: formId } }),
    ]);
    const file = buildResponseFile({
      formTitle: form.title,
      fields: form.fields,
      data: row?.data,
    });
    saveTextFile(responseFileName(form.title), JSON.stringify(file, null, 2));
  };

  return { exportResponse };
}
