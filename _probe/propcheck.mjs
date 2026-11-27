import { PROPS } from "../src/sprites.js";
for (const [k, v] of Object.entries(PROPS)) console.log(k, v.w + "x" + v.h, "foot=" + v.foot, "selfOutlined=" + !!v.selfOutlined);
