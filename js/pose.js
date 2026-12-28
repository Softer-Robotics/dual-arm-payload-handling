// The robot in a solution's joint angles and the box it holds, drawn with three.js. Models: model/ (written by
// manipulation-optimization), kinematics only: each joint turns its body about its axis.
import * as T from "../vendor/three.min.js";

let view = null;

function geometries(meshes, buffer) {
  return Object.fromEntries(Object.entries(meshes).map(([name, m]) => {
    const steps = new Int16Array(buffer, m.vertex_start, 3 * m.vertices);
    const Index = m.index_bytes === 2 ? Uint16Array : Uint32Array;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(Float32Array.from(steps, (v) => v * m.scale), 3));
    g.setIndex(new T.BufferAttribute(new Index(buffer, m.triangle_start, 3 * m.triangles), 1));
    g.computeVertexNormals();
    return [name, g];
  }));
}

const place = (node, pos, [w, x, y, z]) => { node.position.set(...pos); node.quaternion.set(x, y, z, w); return node; };

function build(bodies, shapes) {
  const root = new T.Group(), joints = [], nodes = [];
  for (const b of bodies) {
    const node = place(new T.Group(), b.pos, b.quat);
    (b.parent < 0 ? root : nodes[b.parent]).add(node);
    nodes.push(node);
    if (b.joint) joints.push({ node, index: b.joint.index, axis: new T.Vector3(...b.joint.axis), rest: node.quaternion.clone() });
    for (const m of b.meshes) {
      const material = new T.MeshStandardMaterial({ roughness: 0.65, metalness: 0.05 });
      material.color.setRGB(...m.color, "srgb");
      node.add(place(new T.Mesh(shapes[m.mesh], material), m.pos, m.quat));
    }
  }
  return { root, joints };
}

export async function createPose(node) {
  const [spec, buffer] = await Promise.all([
    fetch("model/robots.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch("model/robots.bin").then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }),
  ]);
  const shapes = geometries(spec.meshes, buffer);
  const robots = Object.fromEntries(Object.entries(spec.robots).map(([k, b]) => [k, build(b, shapes)]));
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, 0.05, 20);
  camera.up.set(0, 0, 1);
  scene.add(new T.HemisphereLight(0xffffff, 0xb8b8b0, 2.2));
  const sun = new T.DirectionalLight(0xffffff, 1.8);
  sun.position.set(1.5, 1, 3);
  scene.add(sun);
  for (const r of Object.values(robots)) scene.add(r.root);
  const cube = new T.BoxGeometry(1, 1, 1);
  const box = new T.Mesh(cube, new T.MeshStandardMaterial({ color: 0xc39a63, roughness: 0.9 }));
  box.add(new T.LineSegments(new T.EdgesGeometry(cube), new T.LineBasicMaterial({ color: 0x8a5a22 })));
  scene.add(box);

  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  node.append(renderer.domElement);
  const controls = new T.OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 0.6;
  controls.maxDistance = 4;
  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);
  new ResizeObserver(() => {
    const w = node.clientWidth, h = node.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    render();
  }).observe(node);

  view = {
    robots, box, camera, scene,
    /** Look at `target` from the same side as the map. */
    look(target) {
      controls.target.set(...target);
      camera.position.set(...target).add(new T.Vector3(1.6, 1.6, 0.8).setLength(2.1));
      controls.update();
      render();
    },
    /** The scene's robot at the angles q, the box at its place, turned by yaw. */
    show(name, q, size, position, yaw) {
      for (const [k, r] of Object.entries(robots)) r.root.visible = k === name;
      for (const j of robots[name].joints) {
        j.node.quaternion.copy(j.rest).multiply(new T.Quaternion().setFromAxisAngle(j.axis, q[j.index]));
      }
      box.scale.set(...size);
      box.position.set(...position);
      box.rotation.set(0, 0, yaw);
      render();
    },
  };
  return view;
}
