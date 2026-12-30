// The world runs independently of the page. All objects read one route and clock.
(() => {
  'use strict';

  // Modern browsers disallow fetch() for file: previews. The offline asset
  // script carries the identical GLB and sky pixels, used only in that case.
  async function loadAssets(progress) {
    const loader = new THREE.GLTFLoader();
    const textures = new THREE.TextureLoader();
    let ship, sky;
    if (location.protocol === 'file:') {
      if (!window.localVoyageAssets) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'offline/assets.js';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Missing offline/assets.js'));
          document.head.append(script);
        });
      }
      const {ship: binary, sky: image} = window.localVoyageAssets;
      const raw = atob(binary);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      progress(90);
      ship = loader.parseAsync(bytes.buffer, '');
      sky = textures.loadAsync('data:image/png;base64,' + image);
    } else {
      ship = loader.loadAsync('models/thousand-sunny.glb', event => {
        if (event.lengthComputable && event.total) progress(Math.round(event.loaded * 100 / event.total));
      });
      sky = textures.loadAsync('sky.png');
    }
    const [model, panorama] = await Promise.all([ship, sky]);
    progress(100);
    return {model: model.scene, panorama};
  }

  function addLighting({scene, view, route, onFrame}) {
    const sun = new THREE.DirectionalLight('#fff6df', 2.95);
    const fill = new THREE.DirectionalLight('#ffeed3', 1.36);
    const haze = new THREE.Fog('#9adaec', 75, 183);
    const sunset = new THREE.Color('#ffac64');
    const clouds = new THREE.Color('#f8bea1');
    scene.fog = haze;
    scene.background = new THREE.Color('#8cddf3');
    scene.add(new THREE.HemisphereLight('#e1f7ff', '#aeced8', 2.25), sun, fill);
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {left: -18, right: 18, top: 19, bottom: -17, far: 107});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.036;
    onFrame(() => {
      sun.castShadow = !view.mobile;
      sun.intensity = 2.95 + 0.11 * Math.sin(route.time * 0.3);
      sun.color.set('#fff6df').lerp(sunset, route.sunset);
      sun.position.set(route.x - 13, 38, route.z + 26);
      sun.target.position.set(route.x, 3, route.z);
      sun.target.updateMatrixWorld();
      fill.position.set(route.x + 22, 25, route.z + 20);
      fill.target.position.set(route.x, 4, route.z);
      fill.target.updateMatrixWorld();
      const amount = THREE.MathUtils.smoothstep(route.z, -28, 0);
      haze.near = THREE.MathUtils.lerp(75, view.mobile ? 73 : 62, amount);
      haze.far = THREE.MathUtils.lerp(183, view.mobile ? 107 : 98, amount);
      haze.color.set('#92ebf5').lerp(clouds, route.sunset);
    });
  }

  function addLandmarks(state) {
    const {scene, view, route, camera, onFrame} = state;
    const {Foosha, Ohara, WaterSeven, Wano, Egghead, Sabaody, RedLine, Loguetown} = GrandLineIslands;
    const islands = {home: Foosha, about: Ohara, skills: WaterSeven,
                     experience: Wano, projects: Egghead, contact: Sabaody};
    function addIsland(builder, {id, x, z, scale, angle}) {
      const coast = new THREE.Group();
      coast.position.set(x, 0, z);
      coast.rotation.y = angle;
      coast.scale.setScalar(scale);
      coast.add(builder(state));
      scene.add(coast);
      // Avoid silhouettes of islands through the fog along the side routes.
      onFrame(() => {
        const distance = Math.hypot(camera.position.x - x, camera.position.z - z);
        const onCourse = z < -50 ? route.z < -8 : route.z > -29;
        coast.visible = onCourse && distance > 16 && distance < (route.z < -8 ? 179 : 114);
        if (id === 'home') coast.scale.setScalar(view.mobile ? 0.368 : scale);
      });
    }
    addIsland(RedLine, {x: -84, z: -85, angle: 0.36, scale: 0.78});
    addIsland(Loguetown, {x: -32, z: -65, angle: 0.3, scale: 1.05});
    for (const berth of Voyage3D.harbors) addIsland(islands[berth.id], berth);
  }

  function addBirds({scene, view, route, onFrame}) {
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute(
      [0, 0, 0, 1.1, 0.1, -0.2, 0.25, 0, 0.18], 3));
    wing.computeVertexNormals();
    const material = new THREE.MeshBasicMaterial({color: '#32505b', side: THREE.DoubleSide});
    const seed = i => {
      const n = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      return n - Math.floor(n);
    };
    for (let i = 0; i < 11; i++) {
      const bird = new THREE.Group();
      const a = new THREE.Mesh(wing, material);
      const b = new THREE.Mesh(wing, material);
      b.scale.x = -1;
      bird.add(a, b);
      bird.scale.setScalar(1.14);
      scene.add(bird);
      onFrame(() => {
        bird.visible = !view.mobile || i < 6;
        if (!bird.visible) return;
        const t = route.time;
        bird.position.set(
          route.x - 26 + i * 6 + Math.sin(t * 0.12 + i) * 8,
          13 + seed(i) * 7 + Math.sin(t * 0.4 + i) * 0.7,
          -27 + route.z - seed(i + 3) * 21
        );
        bird.rotation.y = Math.sin(t * 0.1 + i) * 0.3;
        a.rotation.z = Math.sin(t * 2.1 + i) * 0.28;
        b.rotation.z = -a.rotation.z;
      });
    }
  }

  function startWorld(layer, view, events) {
    const controller = new AbortController();
    const {signal} = controller;
    const frames = [];
    const size = {width: 0, height: 0};
    const clock = {elapsedTime: 0};
    const route = {
      ...Voyage3D.stillWater, p: 0, x: 3, z: 0, time: 0,
      yaw: 0, turn: 0, sunset: 0, intro: 0, orbit: 0
    };
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 1400);
    const gl = new THREE.WebGLRenderer({antialias: true, alpha: false, powerPreference: 'high-performance'});
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    layer.replaceChildren(gl.domElement);
    const state = {
      scene, camera, gl, view, size, signal, clock, route,
      onFrame: fn => frames.push(fn)
    };
    const navigate = Voyage3D.createCourse(state);
    let pending = 0;
    let previousTime = null;
    let running = false;

    function resize() {
      size.width = Math.max(layer.clientWidth, 1);
      size.height = Math.max(layer.clientHeight, 1);
      view.mobile = window.innerWidth < 760;
      gl.shadowMap.enabled = !view.mobile;
      const dpr = Math.max(1, Math.min(devicePixelRatio || 1, view.mobile ? 1.25 : 1.6));
      gl.setPixelRatio(dpr);
      gl.setSize(size.width, size.height, false);
      invalidate();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(layer);
    window.addEventListener('resize', resize, {signal});
    resize();

    function update(delta) {
      navigate(delta);
      clock.elapsedTime = route.time;
      for (const tick of frames) tick(state, delta);
    }
    function draw(time) {
      pending = 0;
      if (signal.aborted || !running) return;
      try {
        const delta = previousTime === null ? 0 : Math.max(0, Math.min((time - previousTime) / 1000, 0.066));
        previousTime = view.motion ? time : null;
        update(view.motion ? delta : 0);
        gl.render(scene, camera);
        if (view.motion) invalidate();
      } catch (error) {
        fail(error);
      }
    }
    // Pausing stops continuous rendering. A new destination, a resize, or
    // a manual camera adjustment still requests a single, up-to-date frame.
    function invalidate() {
      if (running && !pending && !signal.aborted) pending = requestAnimationFrame(draw);
    }
    function dispose() {
      if (signal.aborted) return;
      controller.abort();
      observer.disconnect();
      cancelAnimationFrame(pending);
      running = false;
      gl.domElement.remove();
      gl.dispose();
      gl.forceContextLoss();
    }
    function fail(error) {
      if (signal.aborted) return;
      dispose();
      events.error(error);
    }
    gl.domElement.addEventListener('webglcontextlost', () => fail(new Error('WebGL context lost')), {signal});

    async function prepare() {
      const {model, panorama} = await loadAssets(p => {
        if (!signal.aborted) events.progress(p);
      });
      if (signal.aborted) return;
      addLighting(state);
      scene.add(Voyage3D.createSky(panorama, route, state.onFrame));
      Voyage3D.addOcean(state);
      addLandmarks(state);
      scene.add(Voyage3D.createShip(model, route, state.onFrame));
      addBirds(state);
      update(0);
      // Compile the original materials before fading in the canvas.
      await gl.compileAsync(scene, camera);
      if (signal.aborted) return;
      running = true;
      draw(performance.now());
      if (!signal.aborted) events.ready();
    }
    prepare().catch(fail);
    return {invalidate, dispose};
  }
  window.Voyage3D.startWorld = startWorld;
})();
