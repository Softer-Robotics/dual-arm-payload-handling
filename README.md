# dual-arm-payload-handling

Static project page (GitHub Pages). No build step; it computes nothing, all results come from `data/`.

```bash
python3 -m http.server 8000     # then open http://localhost:8000
```

Data and pictures, from `manipulation-optimization` next to this folder:

```bash
pixi run python -m manipulation_optimization workspace --out ../dual-arm-payload-handling/data/workspace.json --pictures ../dual-arm-payload-handling/img
```

Only add the effort per arm to a data file that exists, without solving again: `workspace --out FILE --evaluate`.

Formulas in `index.html`: LaTeX in an element with class `tex` (`div`: on its own line, `span`: in the text).

Robot models for the 3D pose (only when a robot model changes):

```bash
pixi run python -m manipulation_optimization webmodel ../dual-arm-payload-handling/model
```

`vendor/`: Plotly.js 4.4.0, 3D bundle (MIT); three.js 0.188.0, only the parts used, bundled with esbuild (MIT); KaTeX 0.19.5 (MIT), only the woff2 fonts.
`model/`: simplified meshes of Unitree's G1 and UFACTORY's vacuum gripper (BSD 3-clause, licences next to them).
