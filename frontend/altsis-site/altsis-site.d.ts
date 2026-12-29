/** build.js가 만들어 끼우는 자료: 이 문서의 시연에 나오는 화면만 추린 screens.json */
declare module "altsis:screens" {
  const screens: import("../src/components/screenDemo/screens").TScreenPack;
  export default screens;
}
