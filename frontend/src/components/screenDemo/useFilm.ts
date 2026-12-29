import { useEffect, useState } from "react";
import { altsisFile } from "utils/altsisFile";
import type { Film } from "./film";
import { loadFilm } from "./screens";

/** 시연 화면 자료. 받는 동안과 받지 못했을 때는 null(시연 자리는 빈 화면으로 남고 글은 그대로 읽힌다) */
export const useFilm = (): Film | null => {
  const [film, setFilm] = useState<Film | null>(null);
  useEffect(() => {
    let left = false;
    loadFilm(altsisFile("screens.json"))
      .then((loaded) => !left && setFilm(loaded))
      .catch((err) => console.error(err));
    return () => {
      left = true;
    };
  }, []);
  return film;
};
