/**
 * 발표 묶음(deck/src + deck/ieum)을 src/components/deck/deckBundle.js로 만든다.
 * Run from frontend via prestart / prebuild / pretest. 만든 파일은 저장소에 넣지 않는다.
 */
const path = require("path");
const esbuild = require("esbuild");
const { deckOptions } = require("./bundle");

const outfile = path.join(__dirname, "../src/components/deck/deckBundle.js");
esbuild
  .build(
    deckOptions(path.join(__dirname, "ieum"), { outfile, minify: true, legalComments: "none", banner: { js: "/* eslint-disable */" } }),
  )
  .then(({ metafile }) => {
    const [{ bytes }] = Object.values(metafile.outputs);
    console.log(`deck: ${Math.round(bytes / 1024)}KB`);
  })
  .catch(() => process.exit(1));
