import { nearProps } from "../src/world.js";
let counts = {};
for (const cam of [{x:0,y:0},{x:1200,y:2400},{x:-800,y:600},{x:3500,y:-1200}]) {
  const { props, decals } = nearProps(cam);
  const c = {};
  for (const p of props) c[p.kind] = (c[p.kind] || 0) + 1;
  console.log(cam.x, cam.y, "props:", props.length, JSON.stringify(c), "decals:", decals.length);
}
