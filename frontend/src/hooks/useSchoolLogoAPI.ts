/**
 * @file 학교 로고 API.
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";

export default function useSchoolLogoAPI() {
  const database = useDatabase();

  async function USchoolLogo(props: { params: { _id: string }; data: Blob }) {
    const data = new FormData();
    data.append("img", props.data, "logo.png");
    const { logo } = await database.U({ location: `schools/${props.params._id}/logo`, data });
    return logo as string;
  }

  async function DSchoolLogo(props: { params: { _id: string } }) {
    await database.D({ location: `schools/${props.params._id}/logo` });
  }

  return { USchoolLogo, DSchoolLogo };
}
