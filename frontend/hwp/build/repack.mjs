/**
 * 이음오피스를 받지 않고, 있던 묶음에 글꼴 규칙(fonts.mjs)만 다시 건다.
 *
 *   node frontend/hwp/build/repack.mjs
 */
import { readBundle, readVersion, writeBundle } from "./bundle.mjs";
import { withFonts } from "./fonts.mjs";

const { version, ...from } = readVersion();
writeBundle(withFonts(readBundle()), { engine: version.replace(/-[0-9a-f]{8}$/, ""), ...from });
