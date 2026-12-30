/**
* The eight landmarks of the voyage.
* Positions, scales, materials and animation speeds are in local island space.
* Each builder returns a group with its own meshes. The voyage supplies the
* camera, clock and motion flag via the shared frame loop.
*/
(function (THREE) {
  'use strict';
  const { mergeGeometries } = THREE.BufferGeometryUtils;
  function group(name) {
    const root = new THREE.Group();
    root.name = name;
    return root;
  }
  function painted(geometry) {
    return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  }
  function solid(geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
  const up = new THREE.Vector3(0, 1, 0);
  // Bake solid details into one indexed draw per island or independently moving part.
  // Only carry the attributes used by the vertex-colour material.
  class IslandKit {
    positions = [];
    normals = [];
    colors = [];
    triangles = [];
    tint = new THREE.Color();
    add(g, color, pos, rot, scale) {
      if (!g.attributes.normal)
        g.computeVertexNormals();
      if (scale)
        g.scale(...scale);
      if (rot)
        g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)));
      if (pos)
        g.translate(...pos);
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const base = this.positions.length / 3;
      const { r, g: green, b } = this.tint.set(color);
      for (let i = 0; i < p.count; i++) {
        this.positions.push(p.getX(i), p.getY(i), p.getZ(i));
        this.normals.push(n.getX(i), n.getY(i), n.getZ(i));
        this.colors.push(r, green, b);
      }
      const indices = g.index;
      const length = indices?.count ?? p.count;
      for (let i = 0; i < length; i++)
        this.triangles.push(base + (indices ? indices.getX(i) : i));
      g.dispose();
    }
    box(size, pos, color, rot) {
      this.add(new THREE.BoxGeometry(...size), color, pos, rot);
    }
    cylinder(top, bottom, height, pos, color, segments = 12, rot) {
      this.add(new THREE.CylinderGeometry(top, bottom, height, segments), color, pos, rot);
    }
    ball(radii, pos, color, detail = 0, rot) {
      const g = new THREE.IcosahedronGeometry(1, detail);
      if (!detail)
        g.setAttribute('normal', g.attributes.position.clone());
      this.add(g, color, pos, rot, radii);
    }
    beam(from, to, radius, color, topRadius = radius, sides = 6) {
      const a = new THREE.Vector3(...from);
      const d = new THREE.Vector3(...to).sub(a);
      const rod = new THREE.CylinderGeometry(topRadius, radius, d.length(), sides);
      const centre = a.addScaledVector(d, 0.5);
      rod.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
      this.add(rod, color, centre.toArray());
    }
    finish() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
      g.setIndex(this.triangles);
      return g;
    }
  }

  // #1. Foosha Village
  function Foosha({ onFrame, view }) {
    const oak = '#663b28', lightOak = '#ab6334', white = '#fff0cf', panes = '#254856';
    const roofs = ['#b73a25', '#de612c', '#216d7b', '#913929', '#db8738'];
    const leaves = ['#407e34', '#288048', '#6b9e32', '#499246'];
    const tau = Math.PI * 2;
    const noise = (n) => THREE.MathUtils.euclideanModulo(Math.sin(n * 37.62) * 1937.12, 1);
    // The mill shafts face across the bay. Only the four-sail wheels rotate.
    const mills = [
      { x: 1.5, y: 7.6, z: -2, size: 1, phase: 0.48 },
      { x: -15, y: 6.35, z: -4, size: 0.67, phase: 1 },
      { x: 16, y: 4.95, z: 0, size: 0.59, phase: 0.25 },
    ];

    function millBody(b, { x, y, z, size: s }) {
      const at = (u, v, w) => [x + u * s, y + v * s, z + w * s];
      function tier(top, bottom, low, high, color) {
        b.cylinder(top * s, bottom * s, (high - low) * s, at(0, (low + high) / 2, 0), color, 24);
      }
      tier(2.38, 3.35, -1.4, 8.3, white);
      tier(3.14, 3.52, -1.5, 1.3, '#967054');
      tier(3.22, 3.22, 1.24, 1.52, lightOak);
      tier(3, 3, 5.8, 6.18, oak);
      tier(2.03, 2.5, 8.1, 12.35, '#f3d8a6');
      tier(2.6, 2.53, 8.1, 8.5, '#9f4932');
      tier(2.78, 2.78, 12, 12.5, oak);
      tier(1.56, 2.87, 12.5, 14, '#c83924');
      tier(0.12, 1.62, 13.98, 16.68, '#dc4927');
      tier(0.11, 0.11, 16.2, 17.55, oak);
      b.ball([0.28 * s, 0.3 * s, 0.28 * s], at(0, 17.15, 0), '#e9ac47');
      b.box([1.35 * s, 3 * s, 0.38 * s], at(0, 1.37, 3.17), oak);
      b.box([1.65 * s, 0.25 * s, 0.82 * s], at(0, 2.93, 3.16), '#bd4027');
      for (let i = 0; i < 10; i++) {
        const a = i * tau / 10, u = Math.sin(a), w = Math.cos(a);
        if (i % 2 === 0) {
          b.box([0.88 * s, 1.42 * s, 0.35 * s], at(2.82 * u, 4.35, 2.82 * w), panes, [0, a, 0]);
          b.box([1.06 * s, 0.17 * s, 0.59 * s], at(2.82 * u, 3.66, 2.82 * w), lightOak, [0, a, 0]);
          b.box([0.78 * s, 1.2 * s, 0.38 * s], at(2.14 * u, 10.1, 2.14 * w), panes, [0, a, 0]);
        }
        b.beam(at(2.96 * u, 4.9, 2.96 * w), at(3.74 * u, 6, 3.74 * w), 0.112 * s, oak);
        b.beam(at(3.68 * u, 6, 3.68 * w), at(3.68 * u, 7.25, 3.68 * w), 0.09 * s, oak);
      }
      tier(3.87, 3.87, 5.89, 6.18, lightOak);
      tier(3.82, 3.82, 7.19, 7.37, oak);
      b.beam(at(0, 11.75, 1.6), at(0, 11.75, 4.5), 0.43 * s, oak);
    }

    function wheel() {
      const b = new IslandKit();
      b.cylinder(0.73, 0.83, 1.12, [0, 0, 0], oak, 12, [Math.PI / 2, 0, 0]);
      b.cylinder(0.43, 0.43, 0.24, [0, 0, 0.62], '#e6a24b', 12, [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        const at = (x, y, z) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
        const rot = [0, 0, a];
        b.box([0.32, 9.46, 0.35], at(0, 4.75, 0), oak, rot);
        b.box([1.62, 6.14, 0.14], at(0.92, 5.96, 0), '#ffe7ab', rot);
        b.box([0.15, 6.92, 0.2], at(1.78, 6, 0), oak, rot);
        for (let j = 0; j <= 6; j++)
          b.box([2.16, 0.15, 0.2], at(0.86, 2.58 + 1.13 * j, 0.135), lightOak, rot);
      }
      return b.finish();
    }

    function cottage(b, x, y, z, s, i) {
      const wall = [white, '#f5cc85', '#f7dda6', '#ffefcf'][i % 4];
      const paint = roofs[i % roofs.length];
      const at = (u, v, w) => [x + u * s, y + v * s, z + w * s];
      b.box([4.1 * s, 4 * s, 3.4 * s], at(0, 0.76, 0), wall);
      b.box([4.23 * s, 0.34 * s, 3.48 * s], at(0, 2.62, 0), oak);
      b.box([4.72 * s, 0.28 * s, 5.27 * s], at(0, 2.71, 0), paint);
      // Ridge runs parallel to the quay.
      const profile = new THREE.Shape();
      profile.moveTo(-2.64, 0);
      profile.lineTo(0, 1.93);
      profile.lineTo(2.64, 0);
      profile.closePath();
      b.add(new THREE.ExtrudeGeometry(profile, { depth: 4.84, bevelEnabled: false }), paint, at(-2.42, 2.78, 0), [0, Math.PI / 2, 0], [s, s, s]);
      b.box([4.96 * s, 0.23 * s, 0.35 * s], at(0, 4.68, 0), '#833924');
      b.box([0.52 * s, 1.5 * s, 0.61 * s], at(1.36, 4.03, -0.85), '#945139');
      b.box([0.88 * s, 2.01 * s, 0.22 * s], at(0, 0.95, 1.72), oak);
      for (const side of [-1, 1]) {
        b.box([0.88 * s, 0.97 * s, 0.16 * s], at(1.23 * side, 1.48, 1.71), panes);
        b.box([1.15 * s, 0.16 * s, 0.39 * s], at(1.23 * side, 0.94, 1.8), paint);
        b.box([0.16 * s, 1.04 * s, 1.22 * s], at(2.06 * side, 1.52, 0), panes);
        b.box([0.15 * s, 3.22 * s, 0.18 * s], at(1.96 * side, 1.2, 1.7), lightOak);
      }
    }

    function village() {
      const b = new IslandKit();
      // Overlapping hills form a continuous headland with a low, sandy foreshore.
      const hills = [
        [[0, -0.65, 0], [30.4, 2.28, 17.7], '#e7c17b'],
        [[0, 0, 0], [29.5, 2.87, 16.3], '#8bbf40'],
        [[-12, -0.2, -10], [14, 9.6, 10.4], '#468e47'],
        [[8, -0.5, -10], [17.4, 10.9, 11.6], '#59983d'],
        [[-16, 0, -3], [11.5, 6.85, 11.8], '#81b542'],
        [[2, 0, -2], [15.7, 8.1, 11.8], '#86bc3a'],
        [[16, 0, -0.5], [11.5, 5.55, 9.5], '#66a63b'],
      ];
      for (const [pos, radii, colour] of hills)
        b.ball(radii, pos, colour, 4);
      const ground = (x, z) => Math.max(...hills.map(([[cx, cy, cz], [rx, ry, rz]]) => cy + ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2))));
      mills.forEach((mill) => millBody(b, mill));
      const cottages = [
        [-22, 4, 0.71], [-17.3, 5.7, 0.98], [-12.6, 6.6, 0.86], [-7.6, 7.2, 1.01],
        [-3.2, 8.2, 0.7], [5.4, 7.3, 0.84], [9.5, 6.9, 0.8], [14.2, 6.7, 1],
        [18.8, 6, 0.75], [22.5, 4, 0.66], [-12.6, 11.4, 0.73], [-8.2, 11.9, 0.71],
        [-3.9, 12.2, 0.82], [4, 12, 0.88], [8.7, 11.5, 0.81], [13.1, 10.9, 0.67],
      ];
      cottages.forEach(([x, z, s], i) => cottage(b, x, ground(x, z) - 0.18, z, s, i));
      for (let i = 0; i < 106; i++) {
        const x = (noise(i + 22) - 0.5) * 54, z = (noise(i + 33) - 0.72) * 21;
        const y = ground(x, z);
        if (y < 1.1 || mills.some(m => Math.hypot(x - m.x, z - m.z) < 4 * m.size) || (z > 3 && Math.abs(x) < 21))
          continue;
        const h = 1.62 + 3.26 * noise(i + 55);
        b.beam([x, y - 0.5, z], [x, y + h * 0.6, z], 0.15, oak);
        if (i % 3 === 0)
          b.ball([h * 0.19, h * 0.64, h * 0.19], [x, y + 0.64 * h, z], '#26683c', 1);
        else {
          b.ball([h * 0.44, h * 0.41, h * 0.46], [x, y + h * 0.6, z], leaves[i % 4], 1);
          b.ball([h * 0.35, h * 0.3, h * 0.33], [x + h * 0.11, y + h * 0.82, z], leaves[(i + 2) % 4]);
        }
      }
      for (let i = 0; i < 46; i++) {
        const a = tau * i / 46;
        const r = 0.55 + noise(i + 1) * 0.86;
        b.ball([1.54 * r, 0.77 * r, r], [28.3 * Math.sin(a), 0.13, 16.7 * Math.cos(a)], i % 3 ? '#ad926e' : '#d5b070');
      }
      for (const sign of [-1, 1]) {
        let prev = null;
        for (let i = 0; i < 13; i++) {
          const x = sign * (4.3 + i * 0.68), z = 2.35 + 1.6 * Math.cos(i * 0.28);
          const y = ground(x, z);
          const p = [x, y + 0.72, z];
          b.beam([x, y - 0.32, z], [x, y + 1, z], 0.1, oak);
          if (prev)
            b.beam(prev, p, 0.11, '#f5cd8f');
          prev = p;
        }
      }
      // Timber landing with ribbed planks and painted mooring posts.
      for (let i = 0; i < 23; i++)
        b.box([2.72, 0.24, 0.42], [0, 1.04, 13.56 + i * 0.45], i % 3 ? lightOak : '#ce9151');
      for (const x of [-1.22, 1.22])
        for (let i = 0; i < 5; i++) {
          const z = 15 + i * 2.1;
          b.cylinder(0.19, 0.23, 2.24, [x, 0.67, z], oak, 8);
          b.cylinder(0.21, 0.21, 0.24, [x, 1.72, z], white, 8);
        }
      return b.finish();
    }
    const root = group('Foosha Village');
    root.add(painted(village()));
    const rotor = wheel();
    const wheels = mills.map(({ x, y, z, size, phase }) => {
      const mesh = painted(rotor);
      mesh.position.set(x, y + 11.75 * size, z + 4.55 * size);
      mesh.rotation.z = phase;
      mesh.scale.setScalar(size);
      return mesh;
    });
    root.add(...wheels);
    onFrame((_, delta) => {
      if (!view.motion)
        return;
      wheels.forEach((mesh, i) => {
        mesh.rotation.z -= Math.min(delta, 0.066) * (0.29 + 0.06 * i);
      });
    });
    return root;
  }

  // #2. Ohara
  function Ohara({ onFrame, view }) {
    const { sin, cos, PI } = Math;
    const random = (seed) => THREE.MathUtils.euclideanModulo(sin(seed * 48.35 + 0.32) * 8751.27, 1);
    const stone = '#f2d59d', ivory = '#fbeac7', shade = '#27455a', bark = '#835036';
    const leaves = ['#236445', '#35804b', '#519739', '#81ad37', '#b8c639'];
    const centerZ = -2.5;
    const radial = (angle, radius, height) => [sin(angle) * radius, height, centerZ + cos(angle) * radius];
    // Fluted bark and a broad, flared base. Every window follows the same surface
    // so the upper storeys stay attached as the trunk bends out into the crown.

    function radius(a, y) {
      return 5.2 + 0.038 * (y - 10) ** 2 + 0.16 * sin(10 * a + y / 4) + 0.08 * sin(18 * a - y / 3);
    }

    function trunk(b) {
      const shell = new THREE.CylinderGeometry(1, 1, 20, 64, 12, true);
      const p = shell.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) + 10;
        const a = Math.atan2(p.getX(i), p.getZ(i));
        p.setXYZ(i, ...radial(a, radius(a, y), y));
      }
      shell.computeVertexNormals();
      b.add(shell, bark);
      for (let i = 0; i < 12; i++) {
        const a = (i + 0.5) * PI / 6 + (i === 0 ? 0.1 : i === 11 ? -0.14 : 0);
        const tint = i % 2 ? '#754630' : '#905b36';
        const root = radial(a, 6.6, 4.5);
        const knuckle = radial(a + 0.06, 9, 2.7);
        b.beam(radial(a - 0.05, 5.2, 7.2), root, 0.44, tint, 1.18);
        b.beam(root, knuckle, 1.2, tint, 1.16);
        b.beam(knuckle, radial(a + 0.16, 13 + random(i), 1.4), 1.2, tint, 0.38);
        const fork = radial(a, 9.1, 17 + 1.4 * random(i + 7));
        const limb = radial(a + 0.14, 14.1, 19.8);
        b.beam(radial(a - 0.1, 4, 15.1 + random(i)), fork, 1.37, tint, 1.12);
        b.beam(fork, limb, 1.15, tint, 0.63);
        b.beam(limb, radial(a + 0.24, 17, 22), 0.68, tint, 0.28);
        b.beam(fork, radial(a - 0.29, 12.7, 22.6), 0.78, tint, 0.25);
      }
      // Point each frame radially and curve its arch to the trunk.
      function arch(a, y, w, h, lift, color) {
        const shape = new THREE.Shape();
        shape.moveTo(-w / 2, 0);
        shape.lineTo(-w / 2, h - w / 2);
        shape.absarc(0, h - w / 2, w / 2, PI, 0, true);
        shape.lineTo(w / 2, 0);
        shape.closePath();
        const face = new THREE.ShapeGeometry(shape, 4);
        const v = face.attributes.position;
        for (let i = 0; i < v.count; i++) {
          const z = v.getY(i) + y;
          const angle = a + v.getX(i) / radius(a, z);
          v.setXYZ(i, ...radial(angle, radius(angle, z) + lift, z));
        }
        face.computeVertexNormals();
        b.add(face, color);
      }
      for (let j = 0; j < 3; j++) {
        const y = 7.12 + j * 2.5;
        for (let i = -4; i <= 4; i++) {
          const a = i * 0.39;
          arch(a, y, 1.22, 2.04, 0.19, stone);
          arch(a, y + 0.14, 0.92, 1.76, 0.23, (i + j) % 4 ? shade : '#ffb43b');
          b.box([1.47, 0.18, 0.48], radial(a, radius(a, y) + 0.17, y), ivory, [0, a, 0]);
        }
      }
      arch(0, 2, 3.93, 4.58, 0.32, stone);
      arch(0, 2, 3.32, 4.27, 0.41, shade);
      arch(0, 2, 2.91, 3.87, 0.52, '#b4542c');
      b.beam([0, 2.2, 5.66], [0, 5.8, 4.17], 0.063, '#523327');
    }

    function crown(b) {
      // Several overlapping tiers make a single high, spreading profile.
      for (let j = 0; j < 3; j++) {
        const count = 20 - j * 5;
        const r = 16 - j * 5.35;
        const y = 21.08 + j * 2.95;
        b.ball([r, 4.45, r * 0.73], [0, y, centerZ], leaves[j], 2);
        for (let i = 0; i < count; i++) {
          const a = (i + j * 0.26) * (2 * PI) / count;
          const k = i + 48 * j;
          const w = 4.65 + 1.9 * random(k);
          const size = 3.1 + random(k + 1) * 1.44;
          const x = sin(a) * (r + random(k + 7));
          const z = centerZ + cos(a) * r * 0.74;
          const h = y + sin(a * 3 + j) + random(k + 4);
          b.ball([w, size, w * 0.86], [x, h, z], leaves[j + (random(k + 15) > 0.39 ? 1 : 0)], 1);
          for (let m = 0; m < 3; m++) {
            const angle = a + (m - 1) * 0.79 + 0.28 * random(k + m);
            b.ball([2.5, 1.75, 2.21], [x + w * sin(angle) * 0.79, h + m * 0.88 - 1 + random(k + 9 * m),
              z + w * cos(angle) * 0.65], leaves[Math.min(4, j + m)], 0);
          }
        }
      }
    }

    function library(b, x, z, height, tower) {
      const roof = tower ? '#266e73' : '#af4929';
      const y = 1.55 + height;
      b.box([5.8, height, 4.6], [x, y - height / 2, z], stone);
      b.box([6.16, 0.37, 4.92], [x, y, z], ivory);
      b.box([6, 0.23, 4.7], [x, y - height / 2, z], ivory);
      for (const side of [-1, 1]) {
        b.box([6.52, 0.29, 3.4], [x, y + 0.91, z + side * 1.39], roof, [side * 0.48, 0, 0]);
        b.box([0.44, height, 0.39], [x + side * 2.68, y - height / 2, z + 2.32], ivory);
        for (let j = 0; j < 2; j++)
          b.box([0.1, height * 0.29, 0.77], [x + side * 2.9, y - height * 0.24, z + j * 2 - 1], shade);
      }
      const gable = new THREE.Shape();
      gable.moveTo(-2.38, 0);
      gable.lineTo(2.38, 0);
      gable.lineTo(0, 1.65);
      gable.closePath();
      for (const side of [-1, 1]) {
        b.add(new THREE.ShapeGeometry(gable), stone, [x + side * 2.9, y, z], [0, side * PI / 2, 0]);
      }
      for (let i = -2; i <= 2; i++) {
        const x0 = x + i * 1.02;
        b.box([0.6, height * 0.27, 0.13], [x0, y - height * 0.26, z + 2.32], shade);
        b.box([0.69, height * 0.34, 0.13], [x0, y - height * 0.78, z + 2.32], shade);
        b.cylinder(0.35, 0.35, 0.12, [x0, y - height * 0.61, z + 2.32], shade, 8, [PI / 2, 0, 0]);
      }
      if (tower) {
        b.cylinder(1.45, 1.6, 2.5, [x, y + 1.6, z], ivory, 12);
        b.cylinder(1.82, 1.82, 0.3, [x, y + 2.78, z], stone);
        b.ball([1.76, 1.87, 1.76], [x, y + 2.89, z], roof, 1);
        b.cylinder(0.05, 0.21, 1.47, [x, y + 5.01, z], '#d89029', 6);
        for (let i = -2; i <= 2; i++) {
          const a = i * 0.65;
          b.box([0.49, 0.85, 0.16], [x + 1.47 * sin(a), y + 2.07, z + 1.47 * cos(a)], shade, [0, a, 0]);
        }
      }
    }

    function buildOhara() {
      const b = new IslandKit();
      b.add(new THREE.CylinderGeometry(23, 27, 2.6, 48), '#d3ac71', [0, 0.22, 0], undefined, [1, 1, 0.6]);
      b.add(new THREE.CylinderGeometry(21.7, 23.3, 0.68, 48), '#78a53b', [0, 1.61, 0], undefined, [1, 1, 0.6]);
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * 2 * PI;
        if (Math.abs(sin(a)) < 0.12)
          continue;
        const x = sin(a) * 23, z = cos(a) * 13.8;
        b.ball([3.28, 1.35 + random(i), 2.1], [x, 0.08, z], i % 3 ? '#b98b60' : '#d2aa77');
        b.ball([2.84, 1.15, 2.08], [x * 0.93, 1.24, z * 0.93], leaves[2 + i % 2]);
        if (i % 3 === 0)
          b.ball([2, 1.67, 1.73], [x * 0.85, 1.82, z * 0.85], leaves[1], 1);
      }
      trunk(b);
      crown(b);
      for (const side of [-1, 1]) {
        library(b, side * 16.6, -2.6, side > 0 ? 6.9 : 5.7, true);
        library(b, side * 14.8, 4.4, 4.18, false);
        library(b, side * 8.36, 7.35, side > 0 ? 3.59 : 4.7, false);
        for (let i = 0; i < 6; i++) {
          const x = side * (18.5 + random(i) * 4);
          const z = -4 + i * 1.6;
          const y = 3.6 + random(i + 4) * 2.78;
          b.cylinder(0.22, 0.36, y - 1, [x, (y + 1) / 2, z], bark, 6);
          b.ball([1.32, 2.15, 1.24], [x, y, z], leaves[1 + i % 3], 1);
        }
      }
      b.box([4.2, 0.28, 10], [0, 1.94, 8.5], stone);
      for (let i = 0; i < 6; i++)
        b.box([4.55, 0.61, 0.63], [0, 1.77 - 0.24 * i, 13 + i * 0.45], ivory);
      b.box([3.68, 0.41, 5], [0, 0.64, 17.6], '#a06744');
      for (const x of [-1.79, 1.79])
        for (const z of [15.42, 17.58, 19.76])
          b.cylinder(0.19, 0.21, 2.34, [x, 0.29, z], '#6e4732', 8);
      return b.finish();
    }
    const root = group('Ohara');
    root.add(painted(buildOhara()));
    // Seeded leaves drift through the clearings on either side of the reading rooms.
    const falling = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#bfce36' }), 36);
    falling.frustumCulled = false;
    falling.visible = view.motion;
    root.add(falling);
    const leaf = new THREE.Object3D();
    onFrame(({ clock }) => {
      falling.visible = view.motion;
      if (!view.motion || root.parent?.visible === false)
        return;
      const t = clock.elapsedTime;
      for (let i = 0; i < falling.count; i++) {
        const phase = (t * 0.081 + random(i)) % 1;
        const a = t + 2 * i;
        leaf.position.set((i % 2 ? 1 : -1) * (7 + random(i + 4) * 12) + 1.32 * sin(a), 19.4 - phase * 17.6, 8.2 + random(i + 3) * 5 + cos(a));
        leaf.rotation.set(a * 1.7, a * 1.2, a);
        leaf.scale.set(0.22, 0.08, 0.035).multiplyScalar(sin(PI * phase));
        leaf.updateMatrix();
        falling.setMatrixAt(i, leaf.matrix);
      }
      falling.instanceMatrix.needsUpdate = true;
    });
    return root;
  }

  // #3. Water 7 and the optional Loguetown detour share street-building tools.
  function buildCity({ onFrame, view }, plume) {
    // References: the anime's Water 7 arrival establishing shot (episode 229),
    // https://cdn-www.konbini.com/files/2022/04/water-seven.jpg
    // and the Loguetown execution-square establishing shot:
    // https://multiplayer.net-cdn.it/thumbs/images/2025/05/17/one-piece-loguetown-anime-1_jpg_1600x900_crop_q85.jpg
    // These are reference-built, stylized reconstructions; no screenshot is bundled.
    const TAU = Math.PI * 2;
    const random = (n) => {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    const palette = ['#f0d4a9', '#dfaa8e', '#e9c393', '#d6ded0', '#e7c9ae', '#d6bca4', '#e3c98d', '#becfc5'];
    const roofColors = ['#a8503a', '#bc6041', '#c6754d', '#884b3e', '#687c78'];
    const stone = '#e5d1af', trim = '#f5e4bf', ink = '#46545b';

    function matrix(position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1], parent) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale));
      return parent ? parent.clone().multiply(m) : m;
    }

    class CityBuilder {
      buckets = { stone: [], facades: [], signs: [], water: [] };
      outlines = [];
      add(geometry, color, transform, batch = 'stone', outline = false, atlasTile) {
        const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
        geometry.dispose();
        g.applyMatrix4(transform);
        const count = g.attributes.position.count;
        if (!g.attributes.normal)
          g.computeVertexNormals();
        if (!g.attributes.uv)
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        if (atlasTile !== undefined) {
          const uv = g.attributes.uv;
          const col = atlasTile % 4, row = Math.floor(atlasTile / 4);
          for (let i = 0; i < count; i++)
            uv.setXY(i, (col + 0.012 + uv.getX(i) * 0.976) / 4, 1 - (row + 0.988 - uv.getY(i) * 0.976) / 4);
        }
        const c = new THREE.Color(color), colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++)
          colors.set([c.r, c.g, c.b], i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        this.buckets[batch].push(g);
        if (outline)
          this.outlines.push(new THREE.EdgesGeometry(g, 28));
      }
      box(size, position, color, parent, rotation = [0, 0, 0], outline = false) {
        this.add(new THREE.BoxGeometry(...size), color, matrix(position, rotation, [1, 1, 1], parent), 'stone', outline);
      }
      cylinder(top, bottom, height, position, color, segments = 48, parent) {
        this.add(new THREE.CylinderGeometry(top, bottom, height, segments), color, matrix(position, [0, 0, 0], [1, 1, 1], parent));
      }
      ring(inner, outer, y, color, batch = 'stone', parent) {
        this.add(new THREE.RingGeometry(inner, outer, 96), color, matrix([0, y, 0], [-Math.PI / 2, 0, 0], [1, 1, 1], parent), batch);
      }
      sign(tile, width, height, position, parent, rotation = [0, 0, 0]) {
        this.add(new THREE.PlaneGeometry(width, height), '#ffffff', matrix(position, rotation, [1, 1, 1], parent), 'signs', false, tile);
      }
      finish() {
        const geometries = Object.fromEntries(Object.entries(this.buckets).map(([key, parts]) => {
          const combined = parts.length ? mergeGeometries(parts, false) : new THREE.BufferGeometry();
          parts.forEach((g) => g.dispose());
          combined.computeBoundingBox();
          return [key, combined];
        }));
        const lines = this.outlines.length ? mergeGeometries(this.outlines, false) : new THREE.BufferGeometry();
        this.outlines.forEach((g) => g.dispose());
        return { ...geometries, lines };
      }
    }

    function roundedPath(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + r);
      ctx.arc(x + w / 2, y + r, w / 2, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
    }

    function facadeAtlas() {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1024;
      const ctx = canvas.getContext('2d');
      for (let tile = 0; tile < 16; tile++) {
        const x = (tile % 4) * 256, y = Math.floor(tile / 4) * 256;
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = palette[tile % palette.length];
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = 'rgba(84,64,43,.06)';
        for (let i = 0; i < 100; i++)
          ctx.fillRect(random(i + tile * 17) * 256, random(i * 3 + tile) * 256, 2 + random(i) * 12, 1);
        ctx.fillStyle = '#f7e6c7';
        ctx.fillRect(0, 0, 256, 10);
        ctx.fillRect(0, 85, 256, 7);
        ctx.fillRect(0, 173, 256, 7);
        ctx.fillRect(0, 247, 256, 9);
        ctx.fillStyle = 'rgba(97,69,49,.3)';
        ctx.fillRect(0, 11, 256, 2);
        ctx.fillRect(0, 93, 256, 2);
        ctx.fillRect(0, 181, 256, 2);
        for (let i = 0; i < 13; i++) {
          ctx.fillStyle = i % 2 ? '#ead6b4' : '#f5e4c4';
          ctx.fillRect(0, i * 20, 14, 18);
          ctx.fillRect(242, i * 20, 14, 18);
        }
        const columns = tile % 3 === 0 ? 2 : 3;
        for (let row = 0; row < 3; row++)
          for (let col = 0; col < columns; col++) {
            const wx = 33 + col * (190 / columns), wy = 24 + row * 85, ww = columns === 2 ? 49 : 34;
            ctx.fillStyle = '#f5e4c4';
            roundedPath(ctx, wx - 5, wy - 4, ww + 10, 49, 18);
            ctx.fill();
            ctx.strokeStyle = '#8d8070';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = '#385d68';
            roundedPath(ctx, wx, wy, ww, 43, 16);
            ctx.fill();
            ctx.fillStyle = '#839b9a';
            ctx.fillRect(wx + 3, wy + 16, ww * 0.34, 22);
            ctx.strokeStyle = '#d3c9af';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(wx + ww / 2, wy + 2);
            ctx.lineTo(wx + ww / 2, wy + 42);
            ctx.moveTo(wx + 1, wy + 23);
            ctx.lineTo(wx + ww - 1, wy + 23);
            ctx.stroke();
            if (tile % 2) {
              ctx.fillStyle = tile % 4 === 1 ? '#587d77' : '#99705b';
              ctx.fillRect(wx - 10, wy + 10, 7, 34);
              ctx.fillRect(wx + ww + 3, wy + 10, 7, 34);
              ctx.strokeStyle = 'rgba(35,66,66,.5)';
              ctx.lineWidth = 1;
              for (let s = 0; s < 7; s++) {
                ctx.beginPath();
                ctx.moveTo(wx - 9, wy + 13 + s * 4);
                ctx.lineTo(wx - 4, wy + 13 + s * 4);
                ctx.moveTo(wx + ww + 4, wy + 13 + s * 4);
                ctx.lineTo(wx + ww + 9, wy + 13 + s * 4);
                ctx.stroke();
              }
            }
            if (row === 1 && tile % 3 === 1) {
              ctx.strokeStyle = '#4e5f5d';
              ctx.lineWidth = 2;
              ctx.strokeRect(wx - 8, wy + 35, ww + 16, 14);
              for (let r = 0; r < 7; r++) {
                ctx.beginPath();
                ctx.moveTo(wx - 7 + (r * (ww + 13)) / 6, wy + 35);
                ctx.lineTo(wx - 7 + (r * (ww + 13)) / 6, wy + 49);
                ctx.stroke();
              }
            }
          }
        ctx.restore();
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      return texture;
    }

    function signAtlas() {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1024;
      const ctx = canvas.getContext('2d');
      const labels = [
        '1',
        '2',
        '3',
        '4',
        'GALLEY-LA',
        'DOCK 1',
        'WATER 7',
        'BLUE STATION',
        'LOGUETOWN',
        'SHIPWRIGHTS',
        'MARINE',
        'THE BEGINNING & THE END',
      ];
      labels.forEach((label, i) => {
        const x = (i % 4) * 256, y = Math.floor(i / 4) * 256;
        ctx.save();
        ctx.translate(x, y);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = i < 4 ? '#78644f' : '#405c61';
        ctx.font =
          i < 4
            ? 'bold 205px Georgia'
            : `bold ${label.length > 20 ? 17 : label.length > 10 ? 27 : 36}px Georgia`;
        ctx.fillText(label, 128, 137);
        if (i >= 4) {
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#877959';
          ctx.strokeRect(9, 83, 238, 100);
          ctx.lineWidth = 1;
          ctx.strokeRect(16, 90, 224, 86);
        }
        ctx.restore();
      });
      // The tower's clock is painted into the same atlas, avoiding a new material.
      ctx.save();
      ctx.translate(128, 896);
      ctx.fillStyle = '#f5e9c5';
      ctx.strokeStyle = '#3b5a61';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, 109, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 98, 0, TAU);
      ctx.stroke();
      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * TAU;
        ctx.lineWidth = h % 3 ? 5 : 8;
        ctx.beginPath();
        ctx.moveTo(Math.sin(a) * 82, -Math.cos(a) * 82);
        ctx.lineTo(Math.sin(a) * 94, -Math.cos(a) * 94);
        ctx.stroke();
      }
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-37, -43);
      ctx.moveTo(0, 0);
      ctx.lineTo(63, -33);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, TAU);
      ctx.fillStyle = '#3b5a61';
      ctx.fill();
      ctx.restore();
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      return texture;
    }

    function archShape(width, height, rim = 0) {
      const s = new THREE.Shape(), half = width / 2;
      s.moveTo(-half, 0);
      s.lineTo(half, 0);
      s.lineTo(half, height - half);
      s.absarc(0, height - half, half, 0, Math.PI, false);
      s.closePath();
      if (rim) {
        const p = new THREE.Path(), r = half - rim;
        p.moveTo(-r, 0);
        p.lineTo(-r, height - half);
        p.absarc(0, height - half, r, Math.PI, 0, true);
        p.lineTo(r, 0);
        p.closePath();
        s.holes.push(p);
      }
      return s;
    }

    function roofGeometry(w, d, h) {
      const geometry = new THREE.BufferGeometry();
      const vertices = [
        -w / 2,
        0,
        -d / 2,
        w / 2,
        0,
        -d / 2,
        -w / 2,
        0,
        d / 2,
        w / 2,
        0,
        d / 2,
        0,
        h,
        -d / 2,
        0,
        h,
        d / 2,
      ];
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setIndex([0, 4, 1, 2, 3, 5, 0, 2, 5, 0, 5, 4, 1, 4, 5, 1, 5, 3, 0, 1, 3, 0, 3, 2]);
      geometry.computeVertexNormals();
      return geometry;
    }

    function building(b, position, w, d, h, yaw, variant, hero = false) {
      const p = matrix(position, [0, yaw, 0]), wall = palette[variant % palette.length];
      b.box([w, h, d], [0, h / 2, 0], wall, p, [0, 0, 0], hero);
      b.box([w + 0.14, 0.13, d + 0.14], [0, h + 0.02, 0], trim, p);
      b.box([w + 0.1, 0.12, d + 0.1], [0, 0.12, 0], '#a79880', p);
      b.add(roofGeometry(w + 0.28, d + 0.24, 0.55 + h * 0.09), roofColors[variant % roofColors.length], matrix([0, h + 0.08, 0], [0, 0, 0], [1, 1, 1], p), 'stone', true);
      for (let side = 0; side < 4; side++) {
        const a = (side * Math.PI) / 2, fw = side % 2 ? d : w;
        const offset = side % 2 ? w : d;
        b.add(new THREE.PlaneGeometry(fw - 0.06, h - 0.12), '#ffffff', matrix([Math.sin(a) * (offset / 2 + 0.012), h / 2, Math.cos(a) * (offset / 2 + 0.012)], [0, a, 0], [1, 1, 1], p), 'facades', false, variant % 16);
      }
      if (variant % 3 === 0) {
        b.box([0.32, 0.7, 0.35], [w * 0.28, h + 0.5, -d * 0.2], '#caab8a', p, [0, 0, 0], hero);
        b.box([0.42, 0.1, 0.44], [w * 0.28, h + 0.89, -d * 0.2], trim, p);
      }
      if (hero) {
        const awning = variant % 2 ? '#587f83' : '#ba6450';
        b.box([w * 0.76, 0.09, 0.7], [0, 0.95, d / 2 + 0.28], awning, p, [-0.14, 0, 0], true);
        for (let i = 0; i < 4; i++)
          b.box([w * 0.095, 0.035, 0.7], [-w * 0.3 + i * w * 0.2, 1.01, d / 2 + 0.28], '#f7e3ba', p, [-0.14, 0, 0]);
      }
    }

    function ribbon(points, width, lateral = [1, 0, 0]) {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      const segments = Math.max(24, points.length * 10), positions = [], uvs = [], indices = [];
      const across = new THREE.Vector3(...lateral).normalize().multiplyScalar(width * 0.5);
      let distance = 0, last = curve.getPoint(0);
      for (let i = 0; i <= segments; i++) {
        const p = curve.getPoint(i / segments);
        distance += p.distanceTo(last);
        last = p;
        positions.push(p.x - across.x, p.y - across.y, p.z - across.z, p.x + across.x, p.y + across.y, p.z + across.z);
        uvs.push(0, distance * 0.35, 1, distance * 0.35);
        if (i < segments) {
          const a = i * 2;
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    }

    function tube(points, radius, segments = 24) {
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, 6, false);
    }

    function aqueduct(b, angle, from, to, y, width = 0.75) {
      const parent = matrix([0, 0, 0], [0, angle, 0]), length = to - from;
      b.box([width + 0.36, 0.23, length], [0, y - 0.2, (from + to) / 2], stone, parent);
      for (const x of [-1, 1])
        b.box([0.14, 0.38, length], [x * (width / 2 + 0.1), y, (from + to) / 2], trim, parent);
      b.add(new THREE.PlaneGeometry(width, length), '#ffffff', matrix([0, y + 0.025, (from + to) / 2], [-Math.PI / 2, 0, 0], [1, 1, 1], parent), 'water');
      const arches = Math.max(2, Math.floor(length / 1.4));
      for (let i = 0; i < arches; i++) {
        const z = from + 0.4 + (i * (length - 0.8)) / Math.max(1, arches - 1);
        b.add(new THREE.ExtrudeGeometry(archShape(1.25, 1.45, 0.18), {
          depth: width + 0.25,
          bevelEnabled: false,
          curveSegments: 12,
        }), '#dfc79e', matrix([-(width + 0.25) / 2, y - 1.6, z], [0, Math.PI / 2, 0], [1, 1, 1], parent), 'stone', i % 2 === 0);
      }
    }

    function waterSevenGeometry() {
      const b = new CityBuilder();
      b.cylinder(18.6, 19, 0.9, [0, -0.05, 0], '#b2ada1', 96);
      b.cylinder(17.6, 18.5, 1.2, [0, 0.9, 0], '#c5b99e', 96);
      b.cylinder(16.4, 17.7, 4.2, [0, 3.25, 0], stone, 96);
      b.ring(16.25, 17.4, 5.39, trim);
      b.ring(15.7, 16.35, 5.43, '#ffffff', 'water');
      // Lower quays keep the shipbuilding harbor distinct from the high city.
      for (let i = 0; i < 23; i++) {
        const a = (i / 23) * TAU + 0.12;
        if (Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) > 0)
          continue;
        building(b, [Math.sin(a) * 17.25, 0.9, Math.cos(a) * 17.25], 1.25 + random(i) * 0.45, 1.4, 1.6 + random(i + 7) * 1.4, a, i + 3, Math.cos(a) > 0.3);
      }
      const tiers = [
        { radius: 14.7, base: 5.4, count: 38, w: 1.65, h: 2.65, next: 12.1 },
        { radius: 10.9, base: 9.15, count: 28, w: 1.65, h: 2.5, next: 8.6 },
        { radius: 7.45, base: 12.75, count: 20, w: 1.6, h: 2.2, next: 5.25 },
        { radius: 4.35, base: 16.0, count: 12, w: 1.45, h: 1.85, next: 2.7 },
      ];
      tiers.forEach((t, level) => {
        if (level) {
          b.cylinder(t.radius + 1.45, t.radius + 1.9, 3.4, [0, t.base - 1.7, 0], level % 2 ? '#dfcbaa' : '#eddbb8', 96);
          b.ring(t.radius + 0.5, t.radius + 1.4, t.base + 0.03, trim);
          b.ring(t.radius + 0.55, t.radius + 1.1, t.base + 0.06, '#ffffff', 'water');
        }
        for (let i = 0; i < t.count; i++) {
          const a = (i / t.count) * TAU + (level % 2) * 0.08;
          const channelDistance = Math.abs(Math.sin(a * 4));
          if (channelDistance < 0.27)
            continue;
          const h = t.h + random(i + level * 61) * 0.85, w = t.w + random(i * 3 + level) * 0.25;
          building(b, [Math.sin(a) * t.radius, t.base + 0.05, Math.cos(a) * t.radius], w, 1.45 + random(i + 4) * 0.35, h, a, i + level * 5, level < 2 && Math.cos(a) > 0.1);
          if (level === 0 && i % 5 === 1) {
            const p = matrix([Math.sin(a) * 13.6, t.base, Math.cos(a) * 13.6], [0, a, 0]);
            b.cylinder(0.58, 0.68, h + 1.2, [0, (h + 1.2) / 2, 0], palette[i % 8], 12, p);
            b.add(new THREE.ConeGeometry(0.85, 1.3, 8), roofColors[i % 5], matrix([0, h + 1.7, 0], [0, 0, 0], [1, 1, 1], p), 'stone', true);
          }
        }
        for (let i = 0; i < 56 - level * 10; i++) {
          const a = (i / (56 - level * 10)) * TAU, r = t.radius + 1.25;
          b.box([0.13, 0.38, 0.13], [Math.sin(a) * r, t.base + 0.22, Math.cos(a) * r], trim);
        }
      });
      // Seven distinctive numbered dock mouths, with deep blue interiors and pale voussoirs.
      for (let i = 0; i < 7; i++) {
        const a = ((i - 1) * TAU) / 7, parent = matrix([Math.sin(a) * 17.15, 0.65, Math.cos(a) * 17.15], [0, a, 0]);
        b.add(new THREE.ShapeGeometry(archShape(3.15, 3.55), 20), '#365b62', matrix([0, 0, 0.1], [0, 0, 0], [1, 1, 1], parent));
        b.add(new THREE.ExtrudeGeometry(archShape(3.5, 3.8, 0.33), {
          depth: 0.3,
          bevelEnabled: false,
          curveSegments: 20,
        }), '#f0dfba', matrix([0, 0, 0.15], [0, 0, 0], [1, 1, 1], parent), 'stone', true);
        b.sign(i % 4, 1.2, 1.2, [0, 4.1, 0.52], parent);
        b.add(ribbon([
          [0, 0.45, 0.3],
          [0, 0.3, 0.9],
          [0, -0.45, 1.55],
        ], 2.45), '#ffffff', matrix([0, 0, 0], [0, 0, 0], [1, 1, 1], parent), 'water');
        b.box([3.8, 0.18, 0.7], [0, 4.78, 0], trim, parent);
        for (let n = 0; n < 9; n++) {
          const q = (n / 8) * Math.PI;
          b.box([0.28, 0.45, 0.34], [Math.cos(q) * 1.61, 2.12 + Math.sin(q) * 1.61, 0.34], '#d5bd97', parent, [
            0,
            0,
            q - Math.PI / 2,
          ]);
        }
      }
      // Broad radial canals repeatedly drop from one terrace to the next.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU, p = matrix([0, 0, 0], [0, a, 0]);
        aqueduct(b, a, 5.2, 8.2, 16.48, 0.68);
        aqueduct(b, a, 9, 11.8, 12.9, 0.75);
        aqueduct(b, a, 12.6, 15.6, 9.25, 0.85);
        const falls = [
          [
            [0, 19.15, 3.4],
            [0, 18.8, 4.3],
            [0, 16.48, 5.2],
          ],
          [
            [0, 16.48, 8.2],
            [0, 16.1, 8.7],
            [0, 12.9, 9],
          ],
          [
            [0, 12.9, 11.8],
            [0, 12.6, 12.2],
            [0, 9.25, 12.6],
          ],
          [
            [0, 9.25, 15.6],
            [0, 8.9, 16.1],
            [0, 5.44, 16.5],
          ],
        ];
        falls.forEach((path, j) => b.add(ribbon(path, 1.02 + j * 0.17), '#ffffff', p, 'water'));
      }
      // The two wide fountain bowls and turbulent plume define the skyline.
      b.cylinder(2.5, 3.3, 2.1, [0, 18.2, 0], '#e2d5bc', 48);
      const bowl = (r, y, h) => {
        const points = [
          [0.65, 0],
          [r * 0.45, 0.15],
          [r * 0.72, h * 0.5],
          [r, h * 0.88],
          [r, h],
          [r * 0.9, h],
          [r * 0.68, h * 0.63],
        ].map((p) => new THREE.Vector2(...p));
        b.add(new THREE.LatheGeometry(points, 64), trim, matrix([0, y, 0]), 'stone', true);
        b.ring(0.5, r * 0.93, y + h * 0.93, '#ffffff', 'water');
        b.add(new THREE.TorusGeometry(r * 0.99, 0.12, 6, 64), '#f4e9d3', matrix([0, y + h, 0], [Math.PI / 2, 0, 0]));
      };
      bowl(4.25, 18.35, 1.5);
      b.cylinder(0.85, 1.15, 3, [0, 21.1, 0], '#b9ded7', 32);
      bowl(2.75, 21.65, 1.5);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU, r = 2.6, p = (radius, y) => [Math.sin(a) * radius, y, Math.cos(a) * radius];
        b.add(tube([p(0.3, 23), p(0.9, 25.1 + random(i) * 0.9), p(r, 24.1), p(3.8, 20)], 0.1 + random(i) * 0.055, 28), '#ffffff', matrix(), 'water');
        b.add(tube([p(2.6, 23.05), p(3.2, 22.6), p(3.7, 20.05)], 0.09, 16), '#ffffff', matrix(), 'water');
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        b.add(tube([
          [Math.sin(a) * 0.16, 22.9, Math.cos(a) * 0.16],
          [Math.sin(a) * 0.35, 26.6, Math.cos(a) * 0.35],
          [Math.sin(a) * 1.15, 27.7 - random(i) * 0.5, Math.cos(a) * 1.15],
          [Math.sin(a) * 1.8, 26.6, Math.cos(a) * 1.8],
        ], 0.16, 24), '#ffffff', matrix(), 'water');
      }
      // Exposed hull frames on twin building slips with derricks above the quays.
      for (const side of [-1, 1]) {
        const yard = matrix([side * 17.15, 0.55, 6.5], [0, 0.4 * side, 0]);
        const timber = '#70402b', steel = '#314d58', boom = '#c16d23';
        b.box([7.2, 0.68, 4.1], [0, 0, 0], timber, yard);
        b.box([7.3, 0.2, 4.2], [0, 0.42, 0], '#e0ac72', yard);
        for (let k = -3; k <= 3; k++) {
          const r = (1 - 0.055 * k * k);
          const u = k * 0.82;
          b.add(tube([[u, 2.45, 1.66 * r], [u, 0.95, 1.11 * r], [u, 0.64, 0], [u, 0.95, -1.11 * r], [u, 2.45, -1.66 * r]], 0.125, 10), timber, yard);
        }
        const crane = matrix([2.4 * side, 0.5, -1.3], [0, 0, 0], [1, 1, 1], yard);
        b.box([1.15, 6.5, 1.1], [0, 3.25, 0], steel, crane);
        b.box([1.58, 1.25, 1.52], [0, 6.55, 0], boom, crane);
        b.box([6.5, 0.52, 0.63], [side * 1.5, 7.6, 0], boom, crane, [0, 0, 0.41 * side]);
        b.add(tube([[0, 7, 0], [0, 9.8, 0], [4.37 * side, 8.89, 0], [4.37 * side, 4.48, 0]], 0.08, 16), steel, crane);
        b.box([0.55, 0.7, 0.54], [4.37 * side, 4.4, 0], steel, crane);
      }
      // Shipwright's hall and clearly marked dock sit on the harbor-facing lower tier.
      const dock = matrix([0, 0.65, 17.6]);
      b.box([5.3, 0.28, 2.2], [0, 0, 0], '#b99a6c', dock, [0, 0, 0], true);
      for (const x of [-2.3, 2.3])
        b.cylinder(0.15, 0.2, 1.5, [x, 0.2, 0.8], '#886a45', 8, dock);
      b.box([4.7, 0.9, 0.22], [0, 5.6, -0.5], '#e9d5ae', dock, [0, 0, 0], true);
      b.sign(4, 4.45, 2, [0, 5.6, -0.36], dock);
      b.sign(5, 2.5, 1.25, [0, 0.4, 1.12], dock);
      const station = matrix([-12.2, 0.8, 10.2], [0, -0.6, 0]);
      building(b, [-12.2, 0.8, 10.2], 4.1, 2.2, 2.1, -0.6, 6, true);
      b.sign(7, 3.6, 1.5, [0, 1.5, 1.15], station);
      for (let i = 0; i < 10; i++)
        b.box([0.12, 0.14, 1.4], [-15.7 + i * 0.35, 0.55, 9.6], '#795d45', undefined, [0, -0.6, 0]);
      return b.finish();
    }

    function loguetownGeometry() {
      const b = new CityBuilder();
      b.cylinder(13.6, 14, 0.8, [0, -0.1, 0], '#a7b6ab', 80);
      b.cylinder(13.1, 13.7, 0.9, [0, 0.6, 0], '#d8c8ab', 80);
      b.ring(0, 12.9, 1.06, '#d9c4a4');
      // Open execution square with pale paving and two radial harbor streets.
      b.box([10.3, 0.08, 9.3], [0, 1.11, 2.8], '#e8d7bb');
      for (let i = -5; i <= 5; i++) {
        b.box([0.025, 0.012, 9.2], [i * 0.93, 1.16, 2.8], '#bbaf98');
        b.box([10.3, 0.012, 0.025], [0, 1.16, -1.85 + i * 0.84 + 4.65], '#bbaf98');
      }
      for (let i = 0; i < 25; i++) {
        const a = (i / 25) * TAU;
        if (Math.cos(a) > 0.94)
          continue;
        const r = 10.8 + random(i) * 0.8;
        building(b, [Math.sin(a) * r, 1.08, Math.cos(a) * r], 2.1 + random(i + 1) * 0.5, 2.25, 3.4 + random(i + 9) * 1.8, a + Math.PI, i + 2, Math.cos(a) > -0.6);
      }
      for (const side of [-1, 1])
        for (let i = 0; i < 5; i++)
          building(b, [side * (6.5 + (i % 2) * 0.3), 1.1, 6.5 - i * 3.1], 2.25, 2.8, 3.5 + random(i + side + 20) * 1.3, (side * -Math.PI) / 2, i + (side === 1 ? 7 : 3), true);
      // Civic clock tower: pale masonry, projecting cornices and a dark copper spire.
      const tower = matrix([0, 1.1, -7.2]);
      b.box([3.4, 7.2, 3.2], [0, 3.6, 0], '#dfd5b9', tower, [0, 0, 0], true);
      for (const y of [0.3, 4.6, 7.1, 9.2])
        b.box([3.7, 0.22, 3.5], [0, y, 0], trim, tower);
      b.box([2.85, 2.4, 2.7], [0, 8.35, 0], '#d6c7a7', tower, [0, 0, 0], true);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        b.sign(12, 2.25, 2.25, [Math.sin(a) * 1.44, 8.25, Math.cos(a) * 1.44], tower, [0, a, 0]);
        b.add(new THREE.ShapeGeometry(archShape(0.9, 2.05), 16), '#45626b', matrix([Math.sin(a) * 1.72, 4.8, Math.cos(a) * 1.72], [0, a, 0], [1, 1, 1], tower));
      }
      b.add(new THREE.ConeGeometry(2.55, 3.1, 4), '#5a7774', matrix([0, 10.8, 0], [0, Math.PI / 4, 0], [1, 1, 1], tower), 'stone', true);
      b.cylinder(0.06, 0.09, 0.55, [0, 12.65, 0], '#b9a573', 8, tower);
      // Surrounding arcade gives the plaza a recognizable European civic backdrop.
      const hall = matrix([0, 1.1, -4.8]);
      b.box([9.6, 3.5, 2.7], [0, 1.75, 0], '#e8d8b7', hall);
      b.box([10, 0.22, 3], [0, 3.55, 0], trim, hall);
      for (let i = -3; i <= 3; i++) {
        b.add(new THREE.ShapeGeometry(archShape(0.95, 2.5), 16), '#577275', matrix([i * 1.25, 0.05, 1.37], [0, 0, 0], [1, 1, 1], hall));
        b.add(new THREE.ExtrudeGeometry(archShape(1.15, 2.7, 0.13), {
          depth: 0.14,
          bevelEnabled: false,
          curveSegments: 16,
        }), trim, matrix([i * 1.25, 0.05, 1.4], [0, 0, 0], [1, 1, 1], hall), 'stone', true);
      }
      b.sign(8, 4.6, 1.7, [0, 3.1, 1.58], hall);
      // Roger's execution scaffold is intentionally the focal prop in the open plaza.
      const scaffold = matrix([0, 1.2, 2.5]);
      for (const x of [-1.8, 1.8])
        for (const z of [-1.35, 1.35])
          b.box([0.18, 4.5, 0.18], [x, 2.25, z], '#4d6663', scaffold, [0, 0, 0], true);
      b.box([4, 0.2, 3.2], [0, 3.2, 0], '#9e805a', scaffold, [0, 0, 0], true);
      for (let i = 0; i < 11; i++)
        b.box([0.022, 0.012, 3.1], [-1.85 + i * 0.37, 3.31, 0], '#6b5d49', scaffold);
      for (const z of [-1.4, 1.4]) {
        b.box([3.8, 0.12, 0.12], [0, 4.45, z], '#4d6663', scaffold);
        b.box([3.8, 0.1, 0.1], [0, 3.8, z], '#4d6663', scaffold);
        for (let i = -3; i <= 3; i++)
          b.box([0.075, 1.15, 0.075], [i * 0.55, 3.9, z], '#4d6663', scaffold);
      }
      for (const x of [-1.8, 1.8]) {
        b.box([0.1, 0.1, 2.85], [x, 4.45, 0], '#4d6663', scaffold);
        b.box([0.12, 3.6, 0.12], [x, 1.65, 0], '#526b67', scaffold, [0.65, 0, 0]);
        b.box([0.12, 3.6, 0.12], [x, 1.65, 0], '#526b67', scaffold, [-0.65, 0, 0]);
      }
      for (let i = 0; i < 12; i++)
        b.box([1.1, 0.13, 0.25], [2.6, 0.2 + i * 0.26, 2.3 - i * 0.25], '#8a765d', scaffold);
      for (const x of [-3.6, 3.6]) {
        const fountain = matrix([x, 1.2, 6.4]);
        b.cylinder(1.05, 1.15, 0.35, [0, 0.18, 0], trim, 32, fountain);
        b.ring(0.18, 0.95, 0.38, '#ffffff', 'water', fountain);
        b.cylinder(0.18, 0.35, 1, [0, 0.85, 0], '#d5c4a4', 16, fountain);
        b.add(new THREE.SphereGeometry(0.24, 12, 8), trim, matrix([0, 1.5, 0], [0, 0, 0], [1, 1, 1], fountain));
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU;
          b.add(tube([
            [0, 1.4, 0],
            [Math.sin(a) * 0.5, 1.6, Math.cos(a) * 0.5],
            [Math.sin(a) * 0.8, 0.4, Math.cos(a) * 0.8],
          ], 0.035, 16), '#ffffff', fountain, 'water');
        }
      }
      // Stone harbor, timber jetty and evenly spaced mooring posts.
      b.box([5.3, 0.3, 2.2], [0, 0.72, 12.7], '#c4b393', undefined, [0, 0, 0], true);
      for (let i = -4; i <= 4; i++)
        b.box([0.5, 0.15, 2], [i * 0.56, 0.94, 12.7], '#b5966b');
      for (const x of [-2.3, 2.3])
        b.cylinder(0.12, 0.16, 1.5, [x, 0.8, 13.4], '#74664b', 8);
      return b.finish();
    }

    function flowingWaterMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 } }]),
        fog: true,
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormal;
   #include <fog_pars_vertex>
   void main(){vUv=uv;vWorld=(modelMatrix*vec4(position,1.)).xyz;vNormal=normalize(mat3(modelMatrix)*normal);vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
   #include <fog_vertex>
   }`,
        fragmentShader: `uniform float time;varying vec2 vUv;varying vec3 vWorld;varying vec3 vNormal;
   #include <fog_pars_fragment>
   void main(){
    float flow=vUv.y*8.-time*2.;float streak=pow(.5+.5*sin(vUv.x*53.+sin(flow*1.4)*.8),12.);
    float foam=pow(.5+.5*sin(flow+sin(vUv.x*18.)*.35),20.);
    float edge=pow(abs(vUv.x-.5)*2.,10.);
    float fresnel=pow(1.-abs(dot(normalize(cameraPosition-vWorld),normalize(vNormal))),3.);
    vec3 col=mix(vec3(.005,.20,.42),vec3(.045,.64,.86),.48+sin(flow*.55)*.1);
    col=mix(col,vec3(.88,.98,1.),clamp(streak*.3+foam*.24+edge*.2+fresnel*.23,0.,.85));
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
   }`,
      });
    }
    const root = group(plume ? 'Water 7' : 'Loguetown');
    const geometry = plume ? waterSevenGeometry() : loguetownGeometry();
    const water = flowingWaterMaterial();
    root.add(solid(geometry.stone, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 })), solid(geometry.facades, new THREE.MeshStandardMaterial({ map: facadeAtlas(), roughness: 0.86 })), new THREE.Mesh(geometry.signs, new THREE.MeshStandardMaterial({
      map: signAtlas(), transparent: true, alphaTest: 0.1, roughness: 1, depthWrite: false
    })), new THREE.Mesh(geometry.water, water), new THREE.LineSegments(geometry.lines, new THREE.LineBasicMaterial({
      color: ink, transparent: true, opacity: 0.35, depthWrite: false
    })));

    function fountainSpray() {
      const positions = new Float32Array(90 * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext('2d'), gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.35, '#e5fcff');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 32, 32);
      return { geometry: g, texture: new THREE.CanvasTexture(canvas) };
    }
    const spray = plume ? fountainSpray() : null;
    if (spray) {
      const drops = new THREE.Points(spray.geometry, new THREE.PointsMaterial({
        map: spray.texture,
        color: '#e9fdff',
        size: 0.18,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        sizeAttenuation: true
      }));
      drops.frustumCulled = false;
      root.add(drops);
    }
    onFrame(({ clock }) => {
      const t = view.motion ? clock.elapsedTime : 0;
      water.uniforms.time.value = t;
      if (spray) {
        const positions = spray.geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          const a = i * 2.39996, phase = (random(i) + t * 0.27) % 1, r = 0.3 + phase * (2.3 + random(i + 3));
          positions.setXYZ(i, Math.sin(a) * r, 23.4 + Math.sin(phase * Math.PI) * 3.7 - phase * 1.8, Math.cos(a) * r);
        }
        positions.needsUpdate = true;
      }
    });
    return root;
  }
  function WaterSeven(context) {
    return buildCity(context, true);
  }
  function Loguetown(context) {
    return buildCity(context, false);
  }

  // #4. Wano Country
  function Wano({ onFrame, view }) {
    const red = '#b92524', vermilion = '#df3928', tile = '#16405d', ridge = '#3a8490';
    const gold = '#efac36', plaster = '#ffe7bd', wood = '#532537', ink = '#172639';
    const tau = Math.PI * 2;

    function noise(i) {
      const n = Math.sin(37.3 * i + 119) * 43758.55;
      return n - Math.floor(n);
    }
    // Join two closed, clockwise contours, ordered from bottom to top.

    function band(b, lower, upper, paint) {
      const vertices = [];
      for (let i = 0; i < lower.length; i++) {
        const j = (i + 1) % lower.length;
        vertices.push(...lower[i], ...lower[j], ...upper[j], ...lower[i], ...upper[j], ...upper[i]);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.computeVertexNormals();
      b.add(geometry, paint);
    }

    function mountain(b, x, z, height, width, depth, snow = false) {
      // The same longitudinal gullies run through the broken snowline into the foothills.
      const ring = (radius, level, cut = 0) => Array.from({ length: 38 }, (_, i) => {
        const a = (i / 38) * tau;
        const r = radius * (0.86 + 0.18 * noise(i) + 0.04 * Math.sin(a * 4));
        return [
          x + Math.sin(a) * width * r,
          height * (level + (noise(i + 8) - 0.5) * cut),
          z + Math.cos(a) * depth * r,
        ];
      });
      const coast = ring(1, -0.04), foot = ring(0.62, 0.32, 0.13);
      const rock = ring(0.42, 0.56, 0.1), edge = ring(0.29, 0.77, 0.21);
      const crown = ring(0.17, 1, 0.03), crater = ring(0.09, 0.98);
      band(b, coast, foot, '#365266');
      band(b, foot, rock, '#34476c');
      band(b, rock, edge, '#485f89');
      band(b, edge, crown, snow ? '#dee9ff' : '#567789');
      band(b, crown, crater, snow ? '#fff8e1' : '#6c968b');
      band(b, crater, ring(0, 0.95), '#506087');
    }
    // Hip-and-gable eaves. Each quadrant sweeps up from its centre, with a
    // vermilion soffit and a contrasting line of glazed tiles around the edge.

    function roof(b, x, y, z, w, d, h, large = false) {
      const n = large ? 8 : 4;
      function outline(width, depth, dy, lift) {
        const ring = [];
        for (let k = 0; k < 4; k++) {
          for (let i = 0; i < n; i++) {
            const v = (2 * i) / n - 1;
            ring.push([
              x + [v, 1, -v, -1][k] * width,
              y + h * (dy + Math.pow(v, 4) * lift),
              z + [1, -v, -1, v][k] * depth,
            ]);
          }
        }
        return ring;
      }
      const base = outline(w, d, -0.19, 0.46);
      const lip = outline(w, d, -0.07, 0.46);
      const rim = outline(w, d, 0, 0.46);
      const fold = outline(w * 0.63, d * 0.51, 0.28, 0.17);
      const top = outline(w * 0.31, 0.04, 1, 0.02);
      band(b, outline(w * 0.4, d * 0.4, -0.27, 0), base, wood);
      band(b, base, lip, red);
      band(b, lip, rim, large ? gold : ridge);
      band(b, rim, fold, large ? '#1c556d' : tile);
      band(b, fold, top, tile);
      b.box([w * 0.75, h * 0.14, 0.34], [x, y + h, z], ridge);
      if (!large)
        return;
      for (let j = 0; j < 4; j++) {
        const i = j * n;
        b.beam(rim[i], fold[i], 0.12, ridge);
        b.beam(fold[i], top[i], 0.12, ridge);
        b.ball([0.19, 0.21, 0.19], rim[i], gold);
      }
    }

    function castle(b) {
      const x = 3, z = -2;
      b.cylinder(8, 11, 7, [x, 4.8, z], '#545976', 8, [0, Math.PI / 8, 0]);
      b.cylinder(8.3, 8.3, 0.55, [x, 8.35, z], '#ccb792', 8, [0, Math.PI / 8, 0]);
      for (let i = 0; i < 5; i++) {
        const y = 8.62 + i * 3.95, w = 5.6 - 0.83 * i, d = w * 0.84;
        b.box([2 * w, 3.72, 2 * d], [x, y + 1.86, z], plaster);
        b.box([2 * w + 1.7, 0.35, 2 * d + 1.7], [x, y + 0.12, z], wood);
        b.box([2 * w + 0.08, 1.32, 2 * d + 0.08], [x, y + 1.8, z], ink);
        for (const s of [-1, 1]) {
          const front = z + s * (d + 0.67);
          b.box([2 * w + 1.7, 0.17, 0.18], [x, y + 1.05, front], vermilion);
          b.box([0.18, 0.17, 2 * d + 1.7], [x + s * (w + 0.67), y + 1.05, z], vermilion);
          for (let j = -5 + i; j <= 5 - i; j++) {
            const px = x + (j / (5 - i)) * w;
            b.box([0.19, 3.15, 0.22], [px, y + 1.58, z + s * d], red);
            b.box([0.15, 0.95, 0.16], [px, y + 0.65, front], red);
          }
        }
        roof(b, x, y + 3.1, z, w + 2.5, d + 2.2, 2.1, true);
      }
      for (const s of [-1, 1]) {
        b.beam([x + s * 1.55, 29.6, z], [x + s * 2.2, 30.87, z], 0.39, gold, 0.06);
        b.ball([0.44, 0.3, 0.34], [x + s * 1.51, 29.78, z], gold);
      }
    }

    function cherry(b, x, y, z, scale) {
      const at = (dx, dy, dz) => [x + dx * scale, y + dy * scale, z + dz * scale];
      const fork = at(0.45, 2.4, 0);
      b.beam(at(0, -0.5, 0), fork, scale * 0.55, wood, scale * 0.36);
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 3 + x;
        const r = i === 3 ? 0 : 2.22;
        const px = Math.cos(a) * r, pz = Math.sin(a) * r, py = 4.4 + noise(x + i) + (i === 3 ? 1.9 : 0);
        b.beam(fork, at(px, py, pz), 0.25 * scale, wood, 0.09 * scale);
        b.ball([2.62 * scale, 1.43 * scale, 2.05 * scale], at(px, py, pz), '#d34981', 1);
        for (let j = 0; j < 4; j++) {
          const angle = (j * tau) / 4 + a;
          const center = at(px + 1.5 * Math.cos(angle), py + 0.53 + noise(j + z), pz + Math.sin(angle));
          b.ball([1.64 * scale, 1.11 * scale, 1.51 * scale], center, j % 2 ? '#fa85a9' : '#ffb8ce');
        }
      }
    }

    function torii(b, x, z) {
      for (const side of [-1, 1]) {
        b.beam([x + side * 3, 2, z], [x + side * 2.55, 10.7, z], 0.48, vermilion, 0.38, 10);
        b.cylinder(0.61, 0.75, 1.16, [x + side * 3, 2.7, z], ink);
        b.cylinder(0.65, 0.65, 0.38, [x + side * 2.55, 10.1, z], gold);
        b.box([1.85, 0.59, 1.24], [x + side * 4.77, 11.24, z], ink, [0, 0, side * 0.24]);
      }
      b.box([8.3, 0.53, 0.65], [x, 8.36, z], red);
      b.box([9.4, 0.53, 0.95], [x, 10.49, z], vermilion);
      b.box([8.1, 0.58, 1.25], [x, 11, z], ink);
      b.box([1.07, 1.89, 0.56], [x, 9.53, z], gold);
      b.box([0.79, 1.65, 0.64], [x, 9.53, z], ink);
    }

    function bridge(b) {
      for (let i = -6; i <= 6; i++) {
        const x = i * 1.22, y = 4.5 - 0.046 * x * x;
        for (const z of [13, 15.7]) {
          b.box([0.19, 1.63, 0.21], [x, y + 0.45, z], red);
          b.ball([0.18, 0.19, 0.18], [x, y + 1.36, z], gold);
        }
        if (i === 6)
          continue;
        const mid = x + 0.61, level = 4.5 - 0.046 * mid * mid;
        const angle = -Math.atan(mid * 0.092);
        const run = 1.24 / Math.cos(angle);
        b.box([run, 0.63, 3], [mid, level, 14.35], wood, [0, 0, angle]);
        for (const z of [12.88, 15.82]) {
          for (const dy of [0, 1.11]) {
            b.box([run, dy === 0 ? 0.43 : 0.21, 0.23], [mid, level + dy, z], vermilion, [0, 0, angle]);
          }
        }
      }
    }

    function country() {
      const b = new IslandKit();
      b.ball([28.7, 4.3, 13.7], [0, -0.8, -1], '#41576b', 2);
      b.ball([27.1, 2.67, 13.32], [0, 1, -1], '#5e995e', 2);
      mountain(b, -11.8, -8.5, 27.6, 16, 9.3, true);
      mountain(b, 15.7, -7.7, 17.3, 11.4, 9.1);
      castle(b);
      // Paired landings leave open water under the central span.
      for (const side of [-1, 1]) {
        b.ball([10.8, 2.9, 6.9], [side * 12.6, -0.4, 10], '#486672', 2);
        b.ball([10.4, 1.66, 6.77], [side * 12.6, 0.94, 10], '#6f9950', 2);
        b.box([4, 2.8, 3.5], [side * 8.7, 0.66, 14.2], '#656078');
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI;
          b.ball([1.22, 0.65 + noise(i), 1.34], [side * (12 + 10.6 * Math.cos(a)), 0.05, 10 + Math.sin(a) * 6.5], i % 2 ? '#413d58' : '#375462');
        }
      }
      torii(b, -12, 12);
      bridge(b);
      for (const [x, z, base, w, h] of [
        [-21, 3, 1.2, 3.1, 3.8], [-15.4, 1.8, 2.5, 2.9, 5.5], [-9.6, 1.8, 2.7, 2.7, 4.2],
        [-6, 6.5, 2.5, 2.2, 3.45], [0, 7.8, 2.6, 3.3, 3], [6.4, 7.3, 2.4, 2.2, 3.6],
        [11, 3.6, 2.8, 2.7, 4.7], [16.8, 3.6, 2.3, 2.6, 5.2], [22, 2.8, 1.5, 2.1, 3.9],
        [13.7, 10.7, 2.22, 2.9, 3.6],
      ]) {
        b.box([w * 2, h, 3.8], [x, base + h / 2, z], plaster);
        for (const dx of [-0.86, 0, 0.86])
          b.box([0.26, h, 0.26], [x + dx * w, base + h / 2, z + 1.91], wood);
        b.box([w * 1.85, h * 0.35, 0.17], [x, base + h * 0.57, z + 1.92], ink);
        roof(b, x, base + h, z, w * 1.3, 2.61, 1.71);
        for (const dx of [-1, 1])
          b.ball([0.31, 0.48, 0.31], [x + dx * w, base + h - 0.83, z + 2.23], vermilion);
      }
      for (const [x, y, z, s] of [
        [-23, 1, -1, 1.41], [-18.4, 2, -3, 1.59], [-8.7, 3, -3, 1.49],
        [11, 4, -5, 1.83], [20.2, 2, -2, 1.34], [24, 1, 3.6, 0.91],
        [-19.3, 1.5, 8.8, 1.18], [-6.9, 2.4, 10.9, 0.64], [4.2, 2.5, 9.7, 0.73],
        [9.5, 2.4, 11.6, 0.86], [18.7, 1.8, 10.3, 1.22],
      ])
        cherry(b, x, y, z, s);
      return b.finish();
    }
    const root = group('Wano Country');
    const island = painted(country());
    island.receiveShadow = true;
    const petals = new THREE.BufferGeometry();
    petals.setAttribute('position', new THREE.BufferAttribute(new Float32Array(128 * 3), 3));
    const blossoms = new THREE.Points(petals, new THREE.PointsMaterial({
      color: '#ffc2da', size: 0.3, transparent: true, opacity: 0.84, depthWrite: false
    }));
    blossoms.visible = view.motion;
    blossoms.frustumCulled = false;
    root.add(island, blossoms);
    let t = 0;
    onFrame((_, delta) => {
      blossoms.visible = view.motion;
      if (!view.motion)
        return;
      t += Math.min(delta, 0.06);
      const p = petals.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const age = (noise(i) + 0.13 * t) % 1;
        const x = (i % 2 ? 1 : -1) * (6 + 17 * noise(i + 10));
        p.setXYZ(i, x + age * 4 + Math.cos(i + t), 1 + (1 - age) * 10, 5 + noise(i + 42) * 10 + 1.8 * age);
      }
      p.needsUpdate = true;
    });
    return root;
  }

  // #5. Egghead Island
  function Egghead({ onFrame, view }) {
    // Fabriophase below, Labophase on a manufactured cloud above.
    // Layout reference: https://opwiki.org/wiki/Egghead#Labophase
    const tau = Math.PI * 2;
    const porcelain = '#f5f8eb', indigo = '#27395f', glass = '#147a9e', aqua = '#45ddd8';
    const pink = '#f05389', melon = '#fe9757', lemon = '#ffd261', lilac = '#8e85d0';
    // The pink cap sits above the plum-coloured lab, separate from the white cloud.
    const shellY = 23.6;
    const shellRadius = (h) => 7.6 * Math.sqrt(1 - h * h) * (1 - 0.15 * h);
    // The cut is modelled in both halves, so the dark recess reads from either side.

    function shell(upper) {
      const vertices = [], triangles = [];
      const columns = 48, rows = 9;
      for (let i = 0; i < columns; i++) {
        const a = (i * tau) / columns;
        const zigzag = Math.abs((i % 4) - 2) - 1;
        const end = 0.09 + zigzag * 0.22 + (upper ? 0.042 : -0.042);
        for (let j = 0; j <= rows; j++) {
          const t = j / rows;
          const angle = upper
            ? THREE.MathUtils.lerp(Math.asin(end), Math.PI / 2, t)
            : THREE.MathUtils.lerp(-Math.PI / 2, Math.asin(end), t);
          const h = Math.sin(angle), r = shellRadius(h);
          vertices.push(r * Math.sin(a), shellY + h * 9.3, r * Math.cos(a));
          if (j < rows) {
            const l = i * (rows + 1) + j, r = ((i + 1) % columns) * (rows + 1) + j;
            triangles.push(l, r, l + 1, l + 1, r, r + 1);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      g.setIndex(triangles);
      return g;
    }

    function conduit(b, points, width, color) {
      const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
      b.add(new THREE.TubeGeometry(path, 32, width, 7), color);
    }

    function lab(b) {
      b.add(shell(false), '#823567');
      b.add(shell(true), '#ffa6c7');
      b.cylinder(6.8, 7.15, 6.4, [0, shellY, 0], '#541c48', 36);
      // Keep the supporting cloud bright even in the shadow of the lab.
      b.ball([14.4, 2.15, 11], [0, 15, 0], '#a2bbdf', 3);
      b.ball([13.8, 1.75, 10.8], [0, 15.95, 0], '#e7f6ff', 3);
      for (let i = 0; i < 24; i++) {
        const a = (i * tau) / 24;
        const d = 2.1 + 0.58 * Math.cos(i * 2.3);
        b.ball([2.8, d, 2.45], [12.35 * Math.sin(a), 15.55 + Math.cos(i * 1.4) * 0.45, 9.05 * Math.cos(a)], i % 4 ? '#fffaff' : '#cfddfa', 1);
      }
      for (const y of [14.55, 15.52]) {
        b.add(new THREE.TorusGeometry(15.8, 0.17, 5, 48), '#5265ac', [0, y, 0], [Math.PI / 2, 0, 0], [1, 0.8, 1]);
      }
      // Access locks and rows of portholes on the exposed lower shell.
      for (let i = 0; i < 22; i++) {
        const a = i * tau / 22, h = -0.57, r = shellRadius(h);
        b.box([1.1, 0.48, 0.22], [r * Math.sin(a), shellY + 9.3 * h, r * Math.cos(a)], aqua, [0, a, 0]);
      }
      for (const side of [-1, 1]) {
        const x = side * 10.3;
        b.cylinder(1.7, 1.9, 2.4, [x, 17.4, 1], porcelain);
        b.cylinder(1.8, 1.8, 0.75, [x, 18.4, 1], indigo);
        b.ball([1.8, 1.45, 1.8], [x, 18.85, 1], side < 0 ? pink : lemon, 1);
        b.beam([x, 19.4, 1], [x, 22.35, 1], 0.16, indigo, 0.07);
        b.ball([0.32, 0.32, 0.32], [x, 22.35, 1], pink, 1);
      }
    }

    function tower(b, x, z, y, r, tint, spire = false) {
      const column = (top, bottom, h, centre, c) => b.cylinder(top * r, bottom * r, h, [x, centre, z], c, 12);
      column(0.63, 0.85, y, y / 2, porcelain);
      column(0.67, 0.73, 0.78, y * 0.6, glass);
      column(1.05, 0.66, 0.52, y - 1.12, tint);
      column(0.97, 0.97, 0.89, y - 0.45, indigo);
      column(1.07, 1.07, 0.32, y + 0.1, porcelain);
      b.add(new THREE.SphereGeometry(1, 12, 5, 0, tau, 0, Math.PI / 2), tint, [x, y + 0.24, z], undefined, [r, r * 0.8, r]);
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.55;
        b.box([0.3 * r, 0.44, 0.1], [x + 0.96 * r * Math.sin(a), y - 0.46, z + 0.96 * r * Math.cos(a)], aqua, [0, a, 0]);
      }
      if (spire) {
        column(0.05, 0.1, 2.9, y + r * 0.7 + 1.25, indigo);
        b.ball([0.38, 0.38, 0.38], [x, y + r * 0.7 + 2.72, z], pink, 1);
      }
    }

    function makeIsland() {
      const b = new IslandKit();
      b.ball([27.5, 3.6, 16.4], [0, -0.82, 0], '#758ba0', 4);
      b.ball([26.4, 3.5, 15.6], [0, 0.42, 0], '#71b76c', 4);
      for (let i = 0; i < 30; i++) {
        const a = i * tau / 30;
        const x = 24.8 * Math.sin(a), z = 14.2 * Math.cos(a);
        b.ball([2.6, 1.7 + Math.sin(i * 2.8) * 0.6, 2.3], [x, 0.15, z], i % 2 ? '#88a6ac' : '#c9ccba');
        b.ball([2.3, 1.42, 2.1], [x * 0.93, 1.46, z * 0.94], i % 3 ? '#4c9f75' : '#97c959');
      }
      // The machine that feeds the upper island is visible between the factory roofs.
      b.cylinder(2.2, 4.6, 10.6, [0, 7.3, -2], lilac);
      b.cylinder(3, 2.5, 1.1, [0, 12.32, -2], indigo);
      b.ball([3.4, 2.2, 3.4], [0, 13.4, -2], '#d0e3fd', 1);
      const buildings = [
        [-22, -2, 7.8, 2.05, pink], [-18.8, -5, 16.45, 2.1, aqua, true],
        [-13.6, -4, 11.9, 2.35, lemon], [-7.8, -1, 9.3, 2.7, pink],
        [8.6, -4, 9.8, 2.8, melon], [15.8, -5.3, 12.7, 2.15, pink, true],
        [21.1, -1.8, 14.9, 2.65, lemon, true], [24, 1.5, 6.6, 1.5, lilac],
        [-18.8, 4.5, 7.25, 2.8, melon], [-12.25, 6.8, 9.5, 2, aqua, true],
        [-6, 8.5, 6.8, 3.15, lemon], [0, 6.5, 8.6, 3.65, pink],
        [7.5, 7.4, 6.95, 3.4, aqua], [13.8, 6.45, 9.4, 2.45, lilac],
        [19.8, 4.9, 7.6, 2.25, pink],
      ];
      buildings.forEach(args => tower(b, ...args));
      // Vacuum transit loops thread through the city and curl up to the cloud.
      conduit(b, [[-19, 6, 4], [-25, 12, 1], [-23, 16, -1], [-14, 9, -1], [-10, 15.5, 0]], 0.62, lemon);
      conduit(b, [[12.5, 15, 1], [17, 10, 3], [24.5, 12, 1], [26, 8.5, 1], [19, 4, 6]], 0.68, '#41c6cc');
      conduit(b, [[-21, 6, 5], [-13, 5.2, 10], [-7, 4.7, 12], [3.5, 5, 12.4], [14, 6.2, 10], [20, 7, 5]], 0.49, '#ffb06d');
      // Two projecting harbour arms break the silhouette at the waterline.
      for (const side of [-1, 1]) {
        const x = side * 3.55;
        b.box([2.35, 2.9, 9.2], [x, 0.95, 13.4], '#537489');
        b.box([2.5, 0.45, 9.4], [x, 2.5, 13.4], porcelain);
        b.box([2.36, 0.4, 0.18], [x, 1.47, 18], aqua);
        b.cylinder(0.5, 0.6, 1.8, [x, 3.22, 17], indigo);
        b.ball([0.65, 0.65, 0.65], [x, 4.22, 17], pink, 1);
      }
      lab(b);
      return b.finish();
    }

    function frontier() {
      const b = new IslandKit();
      for (let i = 0; i < 22; i++) {
        const a = i * tau / 22;
        const p = [Math.sin(a) * 12.1, 0, Math.cos(a) * 12.1];
        b.box([1.45, 1.9, 1.08], p, i % 3 ? '#5873a0' : lilac, [0, a, 0]);
        b.box([1.5, 0.46, 1.12], p, i % 3 ? aqua : lemon, [0, a, 0]);
      }
      return b.finish();
    }
    // Wrap the sign around the darker lab just below the broken shell.

    function records() {
      const canvas = document.createElement('canvas');
      canvas.width = 768;
      canvas.height = 168;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff6ea';
      ctx.font = 'bold italic 94px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PUNK RECORDS', 384, 88, 728);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const panel = new THREE.PlaneGeometry(1, 1, 24, 6);
      const v = panel.attributes.position;
      for (let i = 0; i < v.count; i++) {
        const h = (-3.22 + v.getY(i) * 2.8) / 9.3, a = v.getX(i) * 2.2;
        const r = shellRadius(h) + 0.085;
        v.setXYZ(i, Math.sin(a) * r, shellY + h * 9.3, Math.cos(a) * r);
      }
      return { panel, map };
    }
    const root = group('Egghead Island');
    const island = painted(makeIsland());
    const ring = group('Frontier Dome');
    ring.position.y = 27.3;
    ring.rotation.set(0.11, 0, 0.17);
    const orbit = painted(frontier());
    ring.add(orbit);
    const { panel, map } = records();
    const sign = new THREE.Mesh(panel, new THREE.MeshBasicMaterial({
      map, transparent: true, depthWrite: false
    }));
    root.add(island, ring, sign);
    onFrame((_, delta) => {
      if (view.motion)
        orbit.rotation.y += Math.min(delta, 0.066) * 0.14;
    });
    return root;
  }

  // #6. Sabaody Archipelago
  function Sabaody({ onFrame, view }) {
    const TAU = Math.PI * 2;
    const random = (n) => {
      const f = Math.sin(n * 47.77 + 81.13) * 43758.5453;
      return f - Math.floor(f);
    };

    class GeometryBuilder {
      chunks = { solid: [], cloud: [], gold: [], glass: [] };
      add(geometry, color, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0], layer = 'solid') {
        const g = geometry.index ? geometry.toNonIndexed() : geometry;
        if (g !== geometry)
          geometry.dispose();
        g.deleteAttribute('uv');
        g.deleteAttribute('uv1');
        const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale));
        g.applyMatrix4(matrix);
        if (!g.getAttribute('normal'))
          g.computeVertexNormals();
        const c = new THREE.Color(color), count = g.getAttribute('position').count;
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          colors[i * 3] = c.r;
          colors[i * 3 + 1] = c.g;
          colors[i * 3 + 2] = c.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        this.chunks[layer].push(g);
      }
      box(p, s, c, r = [0, 0, 0], layer = 'solid') {
        this.add(new THREE.BoxGeometry(1, 1, 1), c, p, s, r, layer);
      }
      ball(p, s, c, layer = 'solid', detail = 16) {
        this.add(new THREE.SphereGeometry(1, detail, Math.max(8, detail / 2)), c, p, s, [0, 0, 0], layer);
      }
      cylinder(p, top, bottom, height, c, layer = 'solid', r = [0, 0, 0]) {
        this.add(new THREE.CylinderGeometry(top, bottom, height, 16), c, p, [1, 1, 1], r, layer);
      }
      tube(points, start, end, c, layer = 'solid', segments = 24, rib = 0) {
        this.add(curvedTube(points, start, end, segments, rib), c, [0, 0, 0], [1, 1, 1], [0, 0, 0], layer);
      }
      torus(p, radius, tube, c, r = [0, 0, 0], layer = 'solid', arc = TAU) {
        this.add(new THREE.TorusGeometry(radius, tube, 6, 28, arc), c, p, [1, 1, 1], r, layer);
      }
      finish() {
        const result = {};
        for (const layer of Object.keys(this.chunks)) {
          const list = this.chunks[layer];
          if (!list.length)
            continue;
          const merged = mergeGeometries(list, false);
          if (merged) {
            merged.computeBoundingSphere();
            result[layer] = merged;
          }
          list.forEach((g) => g.dispose());
        }
        return result;
      }
    }

    function curvedTube(points, r0, r1, segments = 24, rib = 0) {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      const frames = curve.computeFrenetFrames(segments, false);
      const sides = 10, positions = [], indices = [];
      const offset = new THREE.Vector3();
      for (let s = 0; s <= segments; s++) {
        const t = s / segments, p = curve.getPointAt(t), radius = THREE.MathUtils.lerp(r0, r1, t);
        for (let n = 0; n <= sides; n++) {
          const angle = (n / sides) * TAU;
          const r = radius * (1 + Math.cos(angle * 5 + t * 1.5) * rib);
          offset
            .copy(frames.normals[s])
            .multiplyScalar(Math.cos(angle) * r)
            .addScaledVector(frames.binormals[s], Math.sin(angle) * r)
            .add(p);
          positions.push(offset.x, offset.y, offset.z);
          if (s < segments && n < sides) {
            const a = s * (sides + 1) + n;
            indices.push(a, a + sides + 1, a + 1, a + 1, a + sides + 1, a + sides + 2);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    }

    function makeSabaody() {
      const b = new GeometryBuilder();
      const islands = [
        [-9, 0, 0, 7.5],
        [4, 0, 2, 9.5],
        [12, 0, -7, 5.7],
        [-9, 0, -11, 5.8],
      ];
      islands.forEach(([x, y, z, r], i) => {
        b.ball([x, y + 0.1, z], [r, 1.7, r * 0.76], '#a5d99c');
        b.ball([x, y + 1.1, z], [r * 0.97, 1.25, r * 0.74], ['#85d16d', '#9bda73', '#8dd175', '#72c386'][i]);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * TAU;
          b.ball([x + Math.cos(a) * r * 0.78, 1.1, z + Math.sin(a) * r * 0.58], [1.8, 0.7, 1.5], k % 2 ? '#a0dd71' : '#76c985');
        }
      });
      const trees = [
        [0, 0, 0, 27],
        [-10, 0, -5, 25],
        [10, 0, -7, 28],
        [-7, 0, -12, 28],
        [11, 0, 5, 23],
      ];
      trees.forEach(([x, y, z, h], i) => {
        const lean = (i % 2 ? 1 : -1) * 1.7, base = i === 0 ? 2.3 : 1.65;
        const trunk = [
          [x, y + 1, z],
          [x + 0.3, y + h * 0.25, z + 0.3],
          [x + lean * 0.4, y + h * 0.57, z - 0.6],
          [x + lean, y + h * 0.85, z - 1.2],
          [x + lean * 1.2, y + h, z - 1.8],
        ];
        b.tube(trunk, base, 0.8, i % 2 ? '#63b7bb' : '#78c6c1', 'solid', 44, 0.15);
        // Long cyan streaks follow the bark; roots remain exposed above the water.
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * TAU, pts = trunk.map((p, n) => {
            const r = THREE.MathUtils.lerp(base, 0.8, n / (trunk.length - 1));
            return [p[0] + Math.cos(a) * r * 0.94, p[1], p[2] + Math.sin(a) * r * 0.94];
          });
          b.tube(pts, 0.055, 0.035, k % 2 ? '#409da8' : '#ade6cf', 'solid', 32);
        }
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU + i * 0.7, extent = 4.2 + random(i * 9 + k) * 2.2, ex = x + Math.cos(a) * extent, ez = z + Math.sin(a) * extent;
          b.tube([
            [x + Math.cos(a) * 0.8, 5.7, z + Math.sin(a) * 0.8],
            [x + Math.cos(a) * 2.1, 4.5, z + Math.sin(a) * 2.1],
            [ex, 1.2, ez],
            [ex + Math.cos(a) * 0.6, -0.6, ez + Math.sin(a) * 0.6],
          ], 0.82, 0.23, k % 2 ? '#79c9bd' : '#5fb1b5', 'solid', 24, 0.12);
          b.tube([
            [x + Math.cos(a) * 0.8, 5.95, z + Math.sin(a) * 0.8],
            [x + Math.cos(a) * 2.1, 4.83, z + Math.sin(a) * 2.1],
            [ex, 1.55, ez],
          ], 0.28, 0.13, '#a7d96b', 'solid', 18);
        }
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * TAU + i, endx = x + lean + Math.cos(a) * 4.2, endz = z - 1.5 + Math.sin(a) * 3.8;
          b.tube([
            [x + lean * 0.6, h * 0.68, z - 0.8],
            [x + lean + Math.cos(a) * 1.8, h * 0.86, z + Math.sin(a) * 1.8],
            [endx, h + 0.15, endz],
          ], 0.62, 0.22, '#7cc7bc', 'solid', 18);
          b.ball([endx, h + 0.4, endz], [4.2, 2.3, 3.7], k % 2 ? '#69cb90' : '#49ba87');
          b.ball([endx - 0.7, h + 1.6, endz + 0.3], [3.2, 1.7, 2.9], '#8cdc98');
        }
      });
      // The broad roots bridge between the groves in the recognizable anime silhouette.
      b.tube([
        [-10, 6, -5],
        [-6, 9, -2],
        [-1, 9.8, 1],
        [5, 7.2, 2],
        [10, 4, 5],
      ], 0.95, 0.65, '#70bab2', 'solid', 44, 0.06);
      b.tube([
        [-10, 6.7, -5],
        [-6, 9.65, -2],
        [-1, 10.45, 1],
        [5, 7.85, 2],
        [10, 4.6, 5],
      ], 0.3, 0.24, '#b2e478', 'solid', 44);
      b.tube([
        [0, 10, 0],
        [3, 14, -4],
        [8, 14, -7],
        [11, 8, -8],
      ], 0.62, 0.5, '#7dcac0', 'solid', 32);
      b.tube([
        [-9, 6, -12],
        [-5, 13, -10],
        [1, 15, -7],
        [9, 12, -7],
      ], 0.65, 0.45, '#8bd1c1', 'solid', 32);
      // Raised promenade, railings and tiny shops reveal the scale of the mangroves.
      b.box([-0.8, 2.1, 8.4], [21, 0.32, 2.4], '#c6ab74');
      for (let i = 0; i < 45; i++)
        b.box([-11 + i * 0.47, 2.29, 8.4], [0.035, 0.035, 2.4], '#a18560');
      for (let i = 0; i < 15; i++) {
        const x = -10.6 + i * 1.38;
        b.cylinder([x, 2.95, 9.5], 0.065, 0.065, 1.3, '#faf3cf');
        b.ball([x, 3.64, 9.5], [0.12, 0.12, 0.12], '#f4d187');
      }
      b.tube([
        [-11, 3.4, 9.5],
        [10, 3.4, 9.5],
      ], 0.055, 0.055, '#fff3ce', 'solid', 5);
      const shops = [
        [-9, 2.2, 5.2, '#ec94a4'],
        [-5.4, 2.2, 5.3, '#78d1cf'],
        [-1.8, 2.2, 5.7, '#f3c56e'],
        [3.4, 2.2, 6, '#dd9bd1'],
        [7.3, 2.2, 5, '#a7ce7a'],
      ];
      shops.forEach(([x, y, z, color], i) => {
        const h = 2.8 + (i % 2) * 0.65;
        b.box([x, y + h * 0.5, z], [2.7, h, 2.5], '#fff0d4');
        b.cylinder([x, y + h + 0.28, z], 1.65, 1.65, 0.3, '#fff6d7');
        b.add(new THREE.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI / 2), color, [x, y + h + 0.4, z], [1.67, 1.55, 1.67]);
        b.cylinder([x, y + h + 2.05, z], 0.06, 0.11, 0.7, '#e2bd73', 'gold');
        b.ball([x, y + h + 2.42, z], [0.17, 0.17, 0.17], '#f7db8a', 'gold');
        b.box([x - 0.63, y + 1.35, z + 1.27], [0.62, 1.15, 0.06], '#5c9eaf', [0, 0, 0], 'glass');
        b.box([x + 0.58, y + 0.9, z + 1.27], [0.75, 1.78, 0.06], '#9b7661');
        for (let stripe = 0; stripe < 6; stripe++)
          b.box([x - 1.24 + stripe * 0.5, y + 2.24, z + 1.61], [0.5, 0.14, 0.9], stripe % 2 ? '#fff8e7' : color, [-0.18, 0, 0]);
        for (const side of [-1, 1])
          b.cylinder([x + side * 1.37, y + 1.1, z + 1.94], 0.045, 0.045, 2.3, '#f5eac4');
      });
      // Small bubble gondola wheel, echoing Sabaody Park among the roots.
      const wx = -12.2, wy = 12.3, wz = -1.1, wr = 3.2;
      b.torus([wx, wy, wz], wr, 0.095, '#71a6b6');
      b.torus([wx, wy, wz], wr * 0.58, 0.055, '#82bac2');
      b.tube([
        [wx - 1.9, 2.2, wz],
        [wx, wy, wz],
        [wx + 1.9, 2.2, wz],
      ], 0.12, 0.12, '#a5b7a7', 'solid', 6);
      b.ball([wx, wy, wz + 0.1], [0.34, 0.34, 0.25], '#d9eef2', 'glass');
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU, ex = wx + Math.sin(a) * wr, ey = wy + Math.cos(a) * wr;
        b.tube([
          [wx, wy, wz],
          [ex, ey, wz],
        ], 0.045, 0.045, '#6f9fae', 'solid', 3);
        b.ball([ex, ey - 0.15, wz + 0.1], [0.56, 0.62, 0.52], i % 2 ? '#a7e7eb' : '#bad9ed', 'glass');
        b.torus([ex, ey - 0.15, wz + 0.1], 0.56, 0.045, '#e6f5ef');
      }
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        b.ball([Math.cos(a) * 14, 1.5, Math.sin(a) * 10], [1.5, 0.7, 1.2], i % 2 ? '#59ba7a' : '#b4df70');
      }
      return b.finish();
    }

    function groveNumber() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 320;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 256, 320);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fffde7';
      ctx.strokeStyle = '#4f9291';
      ctx.lineWidth = 3;
      ctx.font = '700 166px Georgia';
      ctx.strokeText('41', 128, 177);
      ctx.fillText('41', 128, 177);
      ctx.font = '600 58px Arial';
      ctx.fillText('G R', 128, 262);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 3.3), new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        toneMapped: false
      }));
      sign.position.set(-0.1, 12.8, 1.48);
      sign.rotation.y = -0.03;
      return sign;
    }
    const bubbleVertex = `
 attribute float aFade;
 varying vec3 vWorldNormal;
 varying vec3 vWorldPosition;
 varying float vFade;
 #include <common>
 #include <fog_pars_vertex>
 void main(){
  vec4 localPosition=instanceMatrix*vec4(position,1.);
  vec4 worldPosition=modelMatrix*localPosition;
  vWorldPosition=worldPosition.xyz;
  vWorldNormal=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
  vFade=aFade;
  vec4 mvPosition=viewMatrix*worldPosition;
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
 }
`;
    const bubbleFragment = `
 uniform float uTime;
 varying vec3 vWorldNormal;
 varying vec3 vWorldPosition;
 varying float vFade;
 #include <common>
 #include <fog_pars_fragment>
 void main(){
  vec3 n=normalize(vWorldNormal),v=normalize(cameraPosition-vWorldPosition);
  float face=clamp(dot(n,v),0.,1.);
  float rim=pow(1.-face,2.1);
  vec3 rainbow=.58+.42*cos(vec3(.3,2.4,4.4)+(1.-face)*9.+n.y*2.1+uTime*.09);
  vec3 color=mix(vec3(.67,.93,1.),rainbow,rim*.78);
  float sparkle=pow(max(dot(reflect(-normalize(vec3(-.5,.8,1.)),n),v),0.),70.);
  color+=vec3(sparkle*.95);
  gl_FragColor=vec4(color,(.025+rim*.53+sparkle*.55)*vFade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
 }
`;
    const root = group('Sabaody Archipelago — Yarukiman Grove 41');
    const staticParts = group('Mangroves and buildings');
    const data = makeSabaody();
    staticParts.add(solid(data.solid, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.84, side: THREE.DoubleSide
    })), solid(data.gold, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.32, metalness: 0.56
    })), new THREE.Mesh(data.glass, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.18, metalness: 0.18,
      emissive: '#65c4d8', emissiveIntensity: 0.15
    })));
    const count = 40;
    const helper = new THREE.Object3D();
    const geometry = new THREE.SphereGeometry(1, 20, 12);
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(1), 1);
    geometry.setAttribute('aFade', fade);
    const material = new THREE.ShaderMaterial({
      vertexShader: bubbleVertex,
      fragmentShader: bubbleFragment,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      fog: true,
    });
    const bubbles = new THREE.InstancedMesh(geometry, material, count);
    bubbles.frustumCulled = false;
    bubbles.renderOrder = 3;
    root.add(staticParts, groveNumber(), bubbles);
    let t = 0;
    let initialized = false;
    onFrame((_, delta) => {
      if (!view.motion && initialized)
        return;
      if (view.motion)
        t += Math.min(delta, 0.06);
      material.uniforms.uTime.value = t;
      for (let i = 0; i < count; i++) {
        const phase = (random(i + 77) + t * (0.012 + random(i + 4) * 0.008)) % 1, a = random(i + 33) * TAU, r = 5 + random(i + 42) * 12;
        helper.position.set(Math.cos(a) * r + Math.sin(t * 0.2 + i) * 0.65, 2.5 + phase * 26, Math.sin(a) * r * 0.67 + 2);
        const size = 0.35 + Math.pow(random(i + 49), 1.8) * 1.65;
        helper.scale.setScalar(size);
        helper.updateMatrix();
        bubbles.setMatrixAt(i, helper.matrix);
        fade.setX(i, Math.min(1, phase * 9, (1 - phase) * 9));
      }
      bubbles.instanceMatrix.needsUpdate = true;
      fade.needsUpdate = true;
      initialized = true;
    });
    return root;
  }

  // Optional detour. Reverse Mountain
  function RedLine({ onFrame, view }) {
    const TAU = Math.PI * 2;
    const noise = (i) => {
      const n = Math.sin(i * 63.719 + 27.3) * 43758.5453;
      return n - Math.floor(n);
    };
    const riverY = (z) => 0.25 + Math.pow(THREE.MathUtils.clamp((14 - z) / 26, 0, 1), 1.08) * 22;
    /** Reverse Mountain miniature: local origin, Y up, sea approach on +Z.
    * The central current flows uphill through stone gates; terraced red rock keeps
    * the characteristic Red Line silhouette. All artwork is procedural geometry.
    */

    function buildMountain() {
      const pieces = [];
      const add = (geometry, color, p = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) => {
        const g = geometry.index ? geometry.toNonIndexed() : geometry;
        if (g !== geometry)
          geometry.dispose();
        g.deleteAttribute('uv');
        g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale)));
        const c = new THREE.Color(color), count = g.getAttribute('position').count, colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          colors[i * 3] = c.r;
          colors[i * 3 + 1] = c.g;
          colors[i * 3 + 2] = c.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        pieces.push(g);
      };
      const box = (p, s, c, r = [0, 0, 0]) => add(new THREE.BoxGeometry(1, 1, 1), c, p, s, r);
      const tube = (points, r, c) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 24, r, 6, false), c);
      const height = (u, z, side) => {
        const bulk = riverY(z) + 1.6 + Math.sin(u * Math.PI) * 11 - u * 12;
        const crags = Math.sin(u * 19 + side) * 0.75 + Math.sin(z * 0.47 + u * 7) * 0.55;
        return Math.max(0.25, Math.min(24.4, bulk + crags));
      };
      const palette = ['#bd493a', '#d6593d', '#e97549', '#c85036', '#f28d55', '#af4033'];
      for (const side of [-1, 1]) {
        const nx = 36, nz = 22, positions = [], colors = [], indices = [];
        for (let iz = 0; iz <= nz; iz++)
          for (let ix = 0; ix <= nx; ix++) {
            const u = ix / nx, z = 12 - (iz / nz) * 24, x = side * (3.05 + u * 29.45);
            const base = height(u, z, side), y = Math.floor(base / 0.8) * 0.8 + Math.sin(ix * 1.9 + iz * 0.7) * 0.12;
            positions.push(x, y, z);
            const c = new THREE.Color(palette[(Math.floor(y / 1.4) + (ix % 2)) % palette.length]);
            colors.push(c.r, c.g, c.b);
            if (ix < nx && iz < nz) {
              const a = iz * (nx + 1) + ix;
              if (side > 0)
                indices.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
              else
                indices.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
            }
          }
        const top = new THREE.BufferGeometry();
        top.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        top.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        top.setIndex(indices);
        top.computeVertexNormals();
        const flat = top.toNonIndexed();
        top.dispose();
        pieces.push(flat);
        // Layered front and rear escarpments have real ledges and vertical fluting.
        for (const zBase of [12, -12])
          for (let ix = 0; ix < nx; ix++) {
            const u = (ix + 0.5) / nx, x = side * (3.05 + u * 29.45), h = height(u, zBase, side), rows = Math.max(2, Math.ceil(h / 1.4));
            for (let j = 0; j < rows; j++) {
              const y = ((j + 0.5) * h) / rows, ledge = (j % 3 === 0 ? 0.45 : 0.05) + noise(ix * 31 + j) * 0.2;
              box([x, y, zBase + (zBase > 0 ? ledge : -ledge)], [(29.45 / nx) * 1.03, (h / rows) * 1.015, 1.1 + ledge], palette[(j + (ix % 2)) % palette.length]);
            }
          }
        // Inner walls frame the climbing sea canal without closing its mouth.
        for (let iz = 0; iz < nz; iz++) {
          const z = 12 - ((iz + 0.5) / nz) * 24, h = riverY(z) + 1.35;
          box([side * 3.12, h * 0.5, z], [0.75, h, (24 / nz) * 1.02], iz % 3 ? '#c74a37' : '#ee7b4b');
          box([side * 3.1, h + 0.05, z], [0.95, 0.28, (24 / nz) * 1.02], '#f5a16b');
        }
        // Angular broken strata, cracks and horizontal veins carry the texture at distance.
        for (let i = 0; i < 17; i++) {
          const x = side * (5 + i * 1.55), u = (Math.abs(x) - 3.05) / 29.45, h = height(u, 11.6, side);
          if (h > 2)
            tube([
              [x, 0.35, 12.72],
              [x + 0.2, h * 0.35, 12.7],
              [x - 0.15, h * 0.7, 12.55],
              [x + 0.25, h, 12.35],
            ], 0.045, '#813b36');
        }
        for (let i = 0; i < 13; i++) {
          const x = side * (6 + noise(i + side + 88) * 24), z = 9 - noise(i + 25) * 18, y = height((Math.abs(x) - 3.05) / 29.45, z, side);
          add(new THREE.IcosahedronGeometry(1, 0), i % 2 ? '#e67a4e' : '#b74736', [x, y + 0.35, z], [0.65 + noise(i) * 1.2, 0.6 + noise(i + 12), 0.8], [0, i, 0]);
        }
        // Pale cliff-top seams, rather than trees, keep the red mass unmistakable.
        tube([
          [side * 5, riverY(7) + 1.8, 7],
          [side * 7, height(0.14, 3, side) + 0.2, 3],
          [side * 12, height(0.3, -2, side) + 0.2, -2],
          [side * 19, height(0.54, -6, side) + 0.2, -6],
        ], 0.095, '#ffc58d');
      }
      // Three carved stone portals along the impossible ascending current.
      for (const [index, z] of [10.8, 3.2, -4.6].entries()) {
        const floor = riverY(z), gateHeight = 5.4 - index * 0.2, stone = index % 2 ? '#ddd8c5' : '#e8e2cb';
        for (const side of [-1, 1]) {
          const x = side * 3.5;
          box([x, floor + 0.4, z], [1.65, 0.8, 1.7], '#a6ac9f');
          box([x, floor + gateHeight * 0.5, z], [0.95, gateHeight, 1.05], stone);
          for (let band = 1; band <= 3; band++)
            box([x, floor + (band * gateHeight) / 4, z], [1.1, 0.14, 1.17], '#9da99d');
          box([x, floor + gateHeight - 0.1, z], [1.55, 0.55, 1.45], '#f4ecd4');
          add(new THREE.ConeGeometry(0.58, 0.8, 4), '#c3cbb8', [x, floor + gateHeight + 0.65, z], [1, 1, 1], [0, Math.PI * 0.25, 0]);
        }
        box([0, floor + gateHeight - 0.05, z], [9.4, 0.85, 1.32], stone);
        box([0, floor + gateHeight + 0.45, z], [10.2, 0.25, 1.6], '#faf0d7');
        box([0, floor + gateHeight - 0.52, z], [7.1, 0.18, 1.05], '#829c95');
        // Incised concentric circle and crossing marks evoke the anime's gate carvings.
        for (const x of [-2, 0, 2]) {
          add(new THREE.TorusGeometry(0.26, 0.035, 5, 16), '#758e88', [x, floor + gateHeight - 0.03, z + 0.68]);
          box([x, floor + gateHeight - 0.03, z + 0.71], [0.52, 0.045, 0.035], '#758e88', [0, 0, Math.PI * 0.25]);
          box([x, floor + gateHeight - 0.03, z + 0.71], [0.045, 0.52, 0.035], '#758e88', [0, 0, Math.PI * 0.25]);
        }
      }
      const geometry = mergeGeometries(pieces, false);
      pieces.forEach((g) => g.dispose());
      geometry.computeBoundingSphere();
      return geometry;
    }

    function canalGeometry() {
      const positions = [], uvs = [], indices = [], steps = 64, across = 6;
      for (let i = 0; i <= steps; i++)
        for (let j = 0; j <= across; j++) {
          const t = i / steps, z = 14 - t * 26, u = j / across, x = (u - 0.5) * (5.6 - t * 0.8);
          positions.push(x, riverY(z) + Math.cos(u * Math.PI * 2) * 0.055, z);
          uvs.push(u, t);
          if (i < steps && j < across) {
            const a = i * (across + 1) + j;
            indices.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
          }
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    }
    const waterVertex = `varying vec2 vUv; varying vec3 vPosition;
 #include <common>
 #include <fog_pars_vertex>
 void main(){vUv=uv;vPosition=position;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
 #include <fog_vertex>
 }`;
    const waterFragment = `uniform float uTime; varying vec2 vUv; varying vec3 vPosition;
 #include <common>
 #include <fog_pars_fragment>
 void main(){
  float flow=vUv.y*25.-uTime*.75;
  float curl=sin(flow*6.283+sin(vUv.x*19.+uTime*.7)*.75);
  float cross=sin(flow*3.14-vUv.x*24.+uTime*.3);
  float edge=pow(abs(vUv.x-.5)*2.,8.);
  float crest=smoothstep(.73,.97,curl)*(.42+.58*smoothstep(-.5,.7,cross));
  float thread=pow(max(0.,sin(vUv.x*67.+flow*.9)),18.)*.35;
  vec3 c=mix(vec3(.015,.39,.69),vec3(.05,.75,.88),.45+cross*.18);
  c=mix(c,vec3(.87,1.,.99),clamp(crest*.9+edge*.8+thread,0.,1.));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
 }`;
    const root = group('Reverse Mountain — the ascending sea');
    const mountain = solid(buildMountain(), new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.94, side: THREE.DoubleSide
    }));
    const water = new THREE.ShaderMaterial({
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
      side: THREE.DoubleSide,
      fog: true,
    });
    const canal = new THREE.Mesh(canalGeometry(), water);
    const foam = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshBasicMaterial({ color: '#e8ffff' }), 42);
    foam.frustumCulled = false;
    root.add(mountain, canal, foam);
    const helper = new THREE.Object3D();
    let t = 0;
    let initialized = false;
    onFrame((_, delta) => {
      if (!view.motion && initialized)
        return;
      if (view.motion)
        t += Math.min(delta, 0.06);
      water.uniforms.uTime.value = t;
      for (let i = 0; i < 42; i++) {
        const along = (noise(i + 18) + t * 0.055) % 1, z = 14 - along * 26, x = (noise(i + 51) - 0.5) * 5.25;
        helper.position.set(x, riverY(z) + 0.08 + Math.sin(t * 2 + i) * 0.025, z);
        const fade = Math.sin(along * Math.PI), size = (0.15 + noise(i) * 0.3) * (0.3 + fade * 0.7);
        helper.scale.set(size * (1.4 + noise(i + 3)), 0.055 + size * 0.08, size * 0.5);
        helper.rotation.set(0.7, 0, noise(i) * 0.5);
        helper.updateMatrix();
        foam.setMatrixAt(i, helper.matrix);
      }
      foam.instanceMatrix.needsUpdate = true;
      initialized = true;
    });
    return root;
  }

  window.GrandLineIslands = {
    Foosha,
    Ohara,
    WaterSeven,
    Wano,
    Egghead,
    Sabaody,
    RedLine,
    Loguetown
  };
})(THREE);
