# dual-arm-payload-handling

Static project page (GitHub Pages). No build step; it computes nothing, all results come from `data/`.

```bash
python3 -m http.server 8000     # then open http://localhost:8000
```

Data and pictures, from `manipulation-optimization` next to this folder:

```bash
pixi run python -m manipulation_optimization workspace --out ../dual-arm-payload-handling/data/workspace.json --pictures ../dual-arm-payload-handling/img
```

`vendor/`: Plotly.js 4.4.0, 3D bundle (MIT).
