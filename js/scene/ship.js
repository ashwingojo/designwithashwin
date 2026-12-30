(() => {
    "use strict";
    const T = THREE;
    // Both primitives of this GLB share a single rigid bind pose and texture atlas.
    // Use its UV islands to pick out the fabric, including the reverse sides.
    function fabric([, y, , u, v]) {
        if (y > 29 && u > 0.971 && u < 0.999 && v > 0.171 && v < 0.187)
            return 'flag';
        if (y > 8 && u > 0.916 && u < 0.963 && v > 0.312 && v < 0.371)
            return 'main';
        if (y > 14 && u > 0.866 && u < 0.894 && v > 0.464 && v < 0.494)
            return 'rear';
        if (y > 11 && u > 0.971 && u < 0.999 && v > 0.235 && v < 0.265)
            return 'gaff';
    }
    function midpoint(a, b) {
        return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, (a[3] + b[3]) / 2, (a[4] + b[4]) / 2];
    }
    // The flags have only two triangles per face. Split the original triangles
    // once on load, interpolating the artwork and welding shared cloth edges.
    function cutCloth() {
        const positions = [], uvs = [], faces = [];
        const kinds = [];
        const points = new Map();
        function stitch(p, kind) {
            const key = p.join(',');
            let i = points.get(key);
            if (i === undefined) {
                i = kinds.length;
                points.set(key, i);
                positions.push(p[0], p[1], p[2]);
                uvs.push(p[3], p[4]);
                kinds.push(kind);
            }
            faces.push(i);
        }
        function split(a, b, c, kind, depth) {
            if (!depth) {
                stitch(a, kind);
                stitch(b, kind);
                stitch(c, kind);
                return;
            }
            const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
            split(a, ab, ca, kind, depth - 1);
            split(ab, b, bc, kind, depth - 1);
            split(ca, bc, c, kind, depth - 1);
            split(ab, bc, ca, kind, depth - 1);
        }
        function separate(source) {
            const { position, uv, normal } = source.attributes;
            const index = source.getIndex();
            const vertex = (i) => [
                position.getX(i),
                position.getY(i),
                position.getZ(i),
                uv.getX(i),
                uv.getY(i),
            ];
            const solid = new T.BufferGeometry();
            const kept = [];
            for (let i = 0; i < index.count; i += 3) {
                const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
                const kind = position.getY(a) > 8 && fabric(vertex(a));
                if (kind && fabric(vertex(b)) === kind && fabric(vertex(c)) === kind) {
                    split(vertex(a), vertex(b), vertex(c), kind, kind === 'flag' ? 4 : kind === 'gaff' ? 3 : 2);
                }
                else
                    kept.push(a, b, c);
            }
            solid.setIndex(kept);
            solid.setAttribute('position', position);
            solid.setAttribute('normal', normal);
            solid.setAttribute('uv', uv);
            return solid;
        }
        function cloth() {
            const geometry = new T.BufferGeometry();
            geometry.setIndex(faces);
            geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
            geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage));
            geometry.computeVertexNormals();
            const normals = geometry.attributes.normal;
            if (normals instanceof T.BufferAttribute)
                normals.setUsage(T.DynamicDrawUsage);
            return { geometry, kinds, rest: positions };
        }
        return { separate, cloth };
    }
    // A single shared flex from the deck up keeps the masts, yards, stays and
    // fabric attached. Three applies this morph in the shadow pass as well.
    function mastFlex(geometry) {
        const pos = geometry.attributes.position;
        const bend = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
        for (let i = 0; i < pos.count; i++) {
            const weight = Math.max(0, (pos.getY(i) - 6) / 26);
            bend.setXYZ(i, 0.74 * weight, 0, 0.23 * weight);
        }
        geometry.morphTargetsRelative = true;
        geometry.morphAttributes.position = [bend];
    }
    const unit = (n) => Math.max(0, Math.min(1, n));
    function windRig(source) {
        const model = new T.Group();
        const cutter = cutCloth();
        const meshes = [];
        const material = source.getObjectByProperty('isMesh', true).material.clone();
        function add(geometry) {
            mastFlex(geometry);
            const mesh = new T.Mesh(geometry, material);
            mesh.castShadow = mesh.receiveShadow = true;
            meshes.push(mesh);
            model.add(mesh);
        }
        source.traverse((child) => {
            if (child instanceof T.Mesh)
                add(cutter.separate(child.geometry));
        });
        const { geometry, kinds, rest } = cutter.cloth();
        add(geometry);
        const { position, uv } = geometry.attributes;
        let lastTime = -1;
        function animate(t) {
            if (t === lastTime)
                return;
            lastTime = t;
            const gust = 0.83 + 0.14 * Math.sin(t * 1.72) + 0.09 * Math.sin(t * 2.87 + 0.8);
            const flex = 0.68 * Math.sin(t * 1.56) + 0.32 * Math.sin(t * 2.63 + 0.52);
            const breeze = t * 7.9 + 0.45 * Math.sin(t * 2.6);
            const lift = 0.1 * Math.sin(t * 3.9);
            for (const mesh of meshes)
                mesh.morphTargetInfluences[0] = flex;
            for (let i = 0; i < kinds.length; i++) {
                const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
                const kind = kinds[i];
                if (kind === 'flag') {
                    const u = unit((uv.getX(i) - 0.971661) / 0.025845);
                    const v = unit((uv.getY(i) - 0.171582) / 0.014213);
                    const wave = breeze - u * 6.65 + v * 0.87 + (z < 0 ? 1.63 : 0);
                    const flutter = Math.sin(wave) + 0.24 * Math.sin(2 * wave + t * 1.32 - v * 1.4);
                    position.setXYZ(i, x + u * gust * (0.92 * flutter + 0.6 * flex), y + u * (0.25 * Math.sin(wave - 0.74) + lift), z - u * (0.24 + 0.13 * Math.cos(2 * wave)));
                }
                else if (kind === 'gaff') {
                    const u = unit((uv.getX(i) - 0.971391) / 0.026402);
                    const v = unit((uv.getY(i) - 0.235206) / 0.029714);
                    const pin = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
                    position.setXYZ(i, x + pin * (0.91 + gust * 0.83 * Math.sin(t * 2.46 + u * 3 - v * 4)), y, z);
                }
                else {
                    const front = kind === 'main';
                    const drop = unit(((front ? 22.2 : 27) - y) / (front ? 13.2 : 12.7));
                    const edge = unit(Math.abs(x) / (front ? 14.34 : 13.18));
                    const weight = Math.sin(Math.PI * drop * 0.72) * (1 - edge * edge);
                    const wave = t * 2.65 - drop * 4.1 + x * 0.24 + (front ? 0 : 1.2);
                    const swell = gust * (0.58 + 1.14 * Math.sin(wave) + 0.38 * Math.sin(x * 0.76 + t * 4.3 - drop * 5));
                    position.setXYZ(i, x + 0.24 * weight * Math.sin(wave), y + 0.38 * weight * drop * Math.sin(wave + 0.96), z + weight * swell);
                }
            }
            position.needsUpdate = true;
            geometry.computeVertexNormals();
        }
        return { model, material, animate };
    }
    // Keep the original model's waterline, texture calibration and flag anchors.
    function createShip(object, route, onFrame) {
        const rig = windRig(object);
        const { model: ship, material } = rig;
        const bounds = new THREE.Box3();
        object.traverse((child) => {
            if (child instanceof THREE.Mesh)
                bounds.union(new THREE.Box3().setFromBufferAttribute(child.geometry.attributes.position));
        });
        const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
        const scale = 13.4 / Math.max(size.x, size.y, size.z);
        ship.scale.multiplyScalar(scale);
        ship.position.set(-center.x * scale, -bounds.min.y * scale - 1.15, -center.z * scale);
        material.roughness = 0.84;
        material.metalness = 0;
        material.color.setScalar(1.54);
        if (material.map) {
            material.map.anisotropy = 4;
            material.map.colorSpace = THREE.SRGBColorSpace;
        }
        material.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float value = dot(diffuseColor.rgb, vec3(.21,.72,.07));
        diffuseColor.rgb=max(vec3(0.),mix(vec3(value),diffuseColor.rgb,1.17));
      `);
        };
        const root = new THREE.Group();
        root.add(ship);
        onFrame(() => {
            rig.animate(route.time);
            root.position.set(route.x, route.heave - Voyage3D.meanLevel - 0.15, route.z);
            root.rotation.set(route.pitch, route.yaw, route.roll, 'YXZ');
        });
        return root;
    }
    Object.assign(window.Voyage3D, { windRig, createShip });
})();
