// Workspace map: reads data/workspace.json (written by manipulation-optimization) and draws it. No results in here.
import { createPose } from "./pose.js";

const NAMES = { a: "A. Suction", b: "B. Hands under the box", c: "C. Clamp" };
const GROUPS = [["Waist", "waist_"], ["Left arm", "left_"], ["Right arm", "right_"]];
// one hue, light = little effort; its light end still shows on white
const SCALE = [[0, "#9dc8f7"], [0.25, "#519ced"], [0.5, "#2370cd"], [0.75, "#0f4a96"], [1, "#07254f"]];
const $ = (id) => document.getElementById(id);
const state = { scene: "a", mass: "5", index: null };
let data, colour, peakMax, ranges, pose;

const points = () => data.scenes[state.scene].masses[state.mass];
const solved = (p) => p.status === "ok" || p.status === "over";
const same = (a, b) => a && b && a.every((v, i) => v === b[i]);
const local = (p) => p.map((v, i) => v - data.origin[i]);
const fixed = (v, n = 2) => v.toFixed(n).replace(/^-(0\.?0*)$/, "$1").replace("-", "−");
const where = (p) => {
  const [x, y, z] = local(p.position);
  const side = Math.abs(y) < 1e-6 ? "centred" : `${fixed(Math.abs(y))} m to its ${y > 0 ? "left" : "right"}`;
  return `${fixed(x)} m in front of the waist, ${side}, ${fixed(Math.abs(z))} m ${z < 0 ? "below" : "above"} it`;
};

function tabs(node, entries, key) {
  node.replaceChildren(...entries.map(([value, label]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.setAttribute("aria-pressed", String(state[key] === value));
    b.onclick = () => { state[key] = value; draw(); };
    return b;
  }));
}

// the convex hull of some spheres, as one smooth body
function body(spheres) {
  const n = 20, m = 10, x = [], y = [], z = [];
  for (const s of spheres) {
    const c = local(s.center);
    for (let j = 0; j <= m; j++) for (let k = 0; k < n; k++) {
      const t = (Math.PI * j) / m, f = (2 * Math.PI * k) / n;
      x.push(c[0] + s.radius * Math.sin(t) * Math.cos(f));
      y.push(c[1] + s.radius * Math.sin(t) * Math.sin(f));
      z.push(c[2] + s.radius * Math.cos(t));
    }
  }
  return { type: "mesh3d", x, y, z, alphahull: 0, color: "#d3d3ce", hoverinfo: "skip", showlegend: false,
    lighting: { ambient: 0.75, diffuse: 0.5, specular: 0 } };
}

function boxEdges(p) {
  const c = local(p.position), h = data.scenes[state.scene].scene.box.size.map((v) => v / 2);
  const cos = Math.cos(p.box_yaw || 0), sin = Math.sin(p.box_yaw || 0);
  const at = (...s) => {
    const [dx, dy, dz] = s.map((v, i) => v * h[i]);
    return [c[0] + cos * dx - sin * dy, c[1] + sin * dx + cos * dy, c[2] + dz];
  };
  const x = [], y = [], z = [];
  for (let i = 0; i < 3; i++) for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const s = [0, 0, 0];
    s[(i + 1) % 3] = a; s[(i + 2) % 3] = b;
    for (const e of [-1, 1]) { s[i] = e; const q = at(...s); x.push(q[0]); y.push(q[1]); z.push(q[2]); }
    x.push(null); y.push(null); z.push(null);
  }
  return { type: "scatter3d", mode: "lines", x, y, z, line: { color: "#8a5a22", width: 4 }, hoverinfo: "skip", showlegend: false };
}

function cloud(list, marker, text) {
  const p = list.map((q) => local(q.position));
  return {
    type: "scatter3d", mode: "markers", showlegend: false, marker,
    x: p.map((v) => v[0]), y: p.map((v) => v[1]), z: p.map((v) => v[2]),
    customdata: list.map((q) => q.index.join()), text: list.map(text), hovertemplate: "%{text}<extra></extra>",
  };
}

function drawMap() {
  const all = points(), of = (s) => all.filter((p) => p.status === s);
  const effort = (list) => ({
    color: list.map((p) => Math.log10(p.effort_arm)), colorscale: SCALE, cmin: colour[0], cmax: colour[1],
  });
  const label = (p) => `effort per arm ${p.effort_arm.toFixed(2)}<br>highest joint load ${Math.round(100 * p.peak)} %`;
  const ticks = [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].filter((t) => Math.log10(t) >= colour[0] && Math.log10(t) <= colour[1]);
  const bar = { cmin: colour[0], cmax: colour[1], colorscale: SCALE, showscale: true, color: [colour[0]], size: 0.01,
    colorbar: { title: { text: "effort per arm", side: "top" }, tickvals: ticks.map(Math.log10), ticktext: ticks.map(String), thickness: 12, len: 0.6, outlinewidth: 0, x: 1 } };
  const o = local(all[0].position);
  const traces = [
    body(data.torso.slice(0, -2)), body(data.torso.slice(-2)), // trunk, head
    { type: "scatter3d", mode: "markers", x: [o[0]], y: [o[1]], z: [o[2]], marker: bar, opacity: 0, hoverinfo: "skip", showlegend: false },
    cloud(of("ok"), { ...effort(of("ok")), symbol: "circle", size: 11 }, label),
    cloud(of("over"), { ...effort(of("over")), symbol: "circle-open", size: 11, line: { width: 3 } }, label),
    cloud(of("collision"), { color: "#c4520f", symbol: "x", size: 4 }, () => "solution collides"),
    cloud(of("none"), { color: "#999", symbol: "x", size: 3 }, () => "no solution found"),
  ];
  const chosen = all.find((p) => same(p.index, state.index));
  if (chosen) traces.push(boxEdges(chosen));
  const axis = (title, i) => ({ range: ranges[i], title: { text: title }, backgroundcolor: "#fff", gridcolor: "#e6e6e2", zeroline: false, showspikes: false, tickfont: { size: 11 }, nticks: 6 });
  const span = ranges.map(([a, b]) => b - a), long = Math.max(...span);
  const layout = {
    margin: { l: 0, r: 0, t: 0, b: 0 }, paper_bgcolor: "#fff", uirevision: "keep", font: { family: "system-ui, sans-serif", color: "#555" },
    scene: { aspectmode: "manual", aspectratio: { x: 1.15 * span[0] / long, y: 1.15 * span[1] / long, z: 1.15 * span[2] / long },
      xaxis: axis("forward [m]", 0), yaxis: axis("left [m]", 1), zaxis: axis("up [m]", 2),
      camera: { eye: { x: 1.6, y: 1.6, z: 0.8 }, center: { x: 0, y: 0, z: -0.12 } } },
  };
  return Plotly.react($("plot"), traces, layout, { responsive: true, displaylogo: false, displayModeBar: false }).then(clickThrough);
}

// Torso and box frame would catch the clicks on points in front of them, also with hoverinfo "skip". Plotly has no option
// for it, so this reaches into its 3D scene (vendored version 4.4.0).
function clickThrough() {
  for (const t of Object.values($("plot")._fullLayout.scene._scene.traces)) {
    if (t.data.hoverinfo !== "skip") continue;
    for (const o of [t.mesh, t.linePlot, t.scatterPlot]) if (o) { o.drawPick = () => {}; o.pick = () => null; }
  }
}

function drawFacts(p) {
  const verdict = { ok: "", over: "At least one joint is above its torque limit.", collision: "This solution collides, so it does not count.", none: "" };
  $("facts").innerHTML = `<h3>${NAMES[state.scene]}, ${state.mass} kg</h3>` + (p ? `<p class="where">Box ${where(p)}</p>` : "") +
    (p && p.tau ? `<dl><div><dt>Effort per arm</dt><dd>${p.effort_arm.toFixed(2)}</dd></div>` +
      `<div><dt>Effort waist</dt><dd>${p.effort_waist.toFixed(2)}</dd></div>` +
      `<div><dt>Total effort</dt><dd>${p.effort.toFixed(2)}</dd></div>` +
      `<div><dt>Highest joint load</dt><dd>${Math.round(100 * p.peak)} %</dd></div></dl>` +
      (p.grip ? `<p class="where">${p.grip === "b_side" ? "Hands from the sides: palms and finger roots carry, not the wrists." : "Hands straight: wrists and finger roots carry."}</p>` : "") +
      (verdict[p.status] && `<p class="verdict">${verdict[p.status]}</p>`) : "");
}

function drawPose(p) {
  if (!pose) return; // still loading, or no 3D here
  const found = Boolean(p && p.q);
  $("pose").classList.toggle("empty", !found);
  $("pose-note").textContent = found ? "" : p ? "No solution found for this box position." : "Click a point in the map.";
  if (found) pose.show(state.scene, p.q, data.scenes[state.scene].scene.box.size, p.position, p.box_yaw || 0);
}

function drawTorques(p) {
  const s = data.scenes[state.scene], node = $("torques");
  node.hidden = !(p && p.tau);
  if (node.hidden) return;
  const groups = GROUPS.map(([title, prefix]) => {
    const joints = s.joints.map((j, i) => [j, i]).filter(([j]) => j.startsWith(prefix));
    return `<div><p class="group">${title}</p>` + joints.map(([j, i]) => {
      const tau = Math.abs(p.tau[i]), u = tau / s.tau_lim[i];
      return `<div class="joint"><span>${j.slice(prefix.length).replace("_", " ")}</span>` +
        `<span class="track${u > 1 + 1e-6 ? " over" : ""}"><b style="width:${(100 * u) / peakMax}%"></b><u style="left:${100 / peakMax}%"></u></span>` +
        `<span>${tau.toFixed(1)} <small>/ ${+s.tau_lim[i].toFixed(1)} Nm</small></span></div>`;
    }).join("") + "</div>";
  }).join("");
  node.innerHTML = `<h3>Joint torques</h3><div class="groups">${groups}</div>` +
    `<p class="key">Bar: torque as a share of the joint's limit. Dashed line: the limit.</p>`;
}

function drawDetail() {
  const p = points().find((q) => same(q.index, state.index));
  drawFacts(p);
  drawPose(p);
  drawTorques(p);
}

function drawNote() {
  const s = data.scenes[state.scene], { date, commits } = s.commits ? s : data, c = s.config;
  const size = s.scene.box.size.map((v) => Math.round(1000 * v)).join(" × ");
  const waist = c.waist_yaw_bound ? `, turned by at most ${Math.round((180 / Math.PI) * c.waist_yaw_bound)}° in this scene` : "";
  const moves = c.free_yaw
    ? `turned about the vertical by up to 45° as it suits; the waist moves too${waist} (the map shows it upright)`
    : "not turned; waist upright and fixed";
  $("note").textContent = `Box ${size} mm, ${moves}; friction values are assumptions; ` +
    `whether the suction gripper can hold the load is not checked. "No solution found" is not a proof that none exists. ` +
    `Computed ${date.slice(0, 10)}, commit ${commits.optimization}.`;
}

function draw() {
  tabs($("scene-tabs"), Object.entries(NAMES), "scene");
  tabs($("mass-tabs"), Object.keys(data.scenes.a.masses).sort((a, b) => a - b).map((m) => [m, `${m} kg`]), "mass");
  $("legend-collision").hidden = !points().some((p) => p.status === "collision");
  drawDetail();
  drawNote();
  return drawMap();
}

// formulas: LaTeX in the page's text; without KaTeX it stays readable as it is
if (window.katex) for (const n of document.querySelectorAll(".tex")) {
  katex.render(n.textContent, n, { displayMode: n.tagName === "DIV", throwOnError: false });
}

// the formulation is folded; a link to it (or to a reference in it) opens it
function unfold(hash) {
  const target = hash.length > 1 && $(hash.slice(1)), box = target && $("formulation").contains(target) && $("formulation").querySelector("details");
  if (!box) return;
  box.open = true;
  target.scrollIntoView();
}
for (const a of document.querySelectorAll('a[href^="#"]')) a.addEventListener("click", () => unfold(a.hash)); // also when the hash stays
addEventListener("hashchange", () => unfold(location.hash));
unfold(location.hash);

fetch("data/workspace.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
  data = d;
  const every = Object.values(d.scenes).flatMap((s) => Object.values(s.masses).flat());
  const e = every.filter(solved).map((p) => Math.log10(p.effort_arm));
  colour = [Math.min(...e), Math.max(...e)]; // the same for all scenes and masses
  peakMax = 1.02 * Math.max(1, ...every.filter((p) => p.peak).map((p) => p.peak));
  // axes: the torso and every box, so that the view stays put whatever is selected
  const [hx, hy, hz] = d.scenes.a.scene.box.size.map((v) => v / 2);
  const half = d.scenes.a.config.free_yaw ? [Math.hypot(hx, hy), Math.hypot(hx, hy), hz] : [hx, hy, hz]; // room for turned boxes
  ranges = ["x", "y", "z"].map((k, i) => {
    const lo = [...d.grid[k].map((v) => v - half[i]), ...d.torso.map((s) => s.center[i] - s.radius)];
    const hi = [...d.grid[k].map((v) => v + half[i]), ...d.torso.map((s) => s.center[i] + s.radius)];
    return [Math.min(...lo) - d.origin[i] - 0.02, Math.max(...hi) - d.origin[i] + 0.02];
  });
  const best = points().filter((p) => p.status === "ok").sort((a, b) => a.effort_arm - b.effort_arm)[0];
  state.index = best ? best.index : null;
  createPose($("pose")).then((view) => {
    pose = view;
    pose.look([d.origin[0] + 0.12, 0, d.origin[2] + 0.17]);
    drawDetail();
  }).catch((err) => { $("pose-note").textContent = `Could not show the robot (${err.message}).`; });
  draw().then(() => $("plot").on("plotly_click", (ev) => {
    const id = ev.points[0].customdata;
    if (id) setTimeout(() => { state.index = id.split(",").map(Number); draw(); });
  }));
}).catch((err) => { $("facts").textContent = `Could not load the data (${err.message}).`; });
