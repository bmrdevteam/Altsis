import { useEffect, useMemo, useState } from "react";
import axios from "axios";

/** 찾은 그림 하나. preview는 고르는 동안에만 보인다. */
export type TFoundPicture = { id: string; width: number; height: number; preview: string; page: string | null; by: string; tags: string };
type TFound = { enabled: boolean; pictures: TFoundPicture[] };

const get = async <T>(path: string, options: { params?: object; responseType?: "arraybuffer" } = {}): Promise<T> => {
  const { data } = await axios({
    method: "get",
    url: `${process.env.REACT_APP_SERVER_URL}/api/ai/pictures${path}`,
    withCredentials: true,
    ...options,
  });
  return data;
};

const api = {
  RPictures: async (q: string) => (await get<TFound>("", { params: { q } })).pictures,
  /** 그림 파일. 받지 못하면 던진다. */
  RPicture: (id: string) => get<ArrayBuffer>(`/${encodeURIComponent(id)}`, { responseType: "arraybuffer" }),
};

let enabled: Promise<boolean> | null = null;
const askEnabled = () => {
  enabled ??= get<TFound>("").then(
    (found) => found.enabled === true,
    () => {
      enabled = null;
      return false;
    }
  );
  return enabled;
};

/** 이 학교에서 그림 찾기를 쓸 수 있는가. 서버에 키가 없으면 단추를 두지 않는다. */
export const usePicturesEnabled = (when = true): boolean => {
  const [found, setFound] = useState(false);
  useEffect(() => {
    if (!when) return;
    let gone = false;
    void askEnabled().then((value) => !gone && setFound(value));
    return () => {
      gone = true;
    };
  }, [when]);
  return found;
};

export default function usePictureAPI() {
  return useMemo(() => api, []);
}
