(() => {
    "use strict";
    const T = THREE;
    const { Water } = THREE;
    const { swells, spacing, trailCount, meanLevel, SternTrack } = Voyage3D;
    // Tileable wind waves and two independent channels of turbulent foam.
    // Generated once at startup so the fragment shader only needs texture reads.
    function wavePixels(size) {
        const data = new Uint8Array(size * size * 4);
        let seed = 291123;
        const rand = () => {
            seed = (1664525 * seed + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        const height = new Float32Array(size * size);
        const turbulence = new Float32Array(height.length);
        const bubbles = new Float32Array(height.length);
        function addLayer(field, n, amplitude) {
            const cells = Float32Array.from({ length: n * n }, () => rand() * 2 - 1);
            for (let i = 0; i < field.length; i++) {
                const x = i % size * n / size, y = Math.floor(i / size) * n / size;
                const u = Math.floor(x), v = Math.floor(y);
                const x0 = u, x1 = (u + 1) % n, y0 = v * n, y1 = (v + 1) % n * n;
                const a = (x - u) ** 2 * (3 - 2 * (x - u)), b = (y - v) ** 2 * (3 - 2 * (y - v));
                const top = cells[x0 + y0] * (1 - a) + cells[x1 + y0] * a;
                const bottom = cells[x0 + y1] * (1 - a) + cells[x1 + y1] * a;
                field[i] += (top * (1 - b) + bottom * b) * amplitude;
            }
        }
        for (let i = 0; i < 5; i++) {
            const n = 6 * 2 ** i;
            addLayer(height, n, 0.49 ** i);
            addLayer(turbulence, n, 0.75 ** i);
            addLayer(bubbles, n, 0.86 ** i);
        }
        const pack = (v) => Math.max(0, Math.min(255, Math.round(128 + 127 * v)));
        for (let i = 0; i < height.length; i++) {
            const x = i % size, row = i - x;
            const dx = height[row + (x + 1) % size] - height[row + (x + size - 1) % size];
            const dz = height[(i + size) % height.length] - height[(i + height.length - size) % height.length];
            data[i * 4] = pack(dx * 4.6);
            data[i * 4 + 1] = pack(dz * 4.6);
            data[i * 4 + 2] = pack(turbulence[i] * 0.63);
            data[i * 4 + 3] = pack(bubbles[i] * 0.61);
        }
        return data;
    }
    const seaVaryings = /* glsl */ `
  uniform vec3 vessel;
  uniform vec2 currentOffset;
  uniform float drive;
  varying vec3 vSwell;
  varying vec3 vWake;

  vec2 toHull(vec2 delta) {
    float c = cos(vessel.z), s = sin(vessel.z);
    return mat2(c, s, -s, c) * delta;
  }
  float waveFront(float d) {
    return 1.32 * sqrt(clamp(d, 0., 2.4)) + .32 * max(d, 0.);
  }
`;
    const waveCalls = swells.map(({ kx, kz, amplitude, frequency }) => 'addWave(p, vec2(' + kx + ', ' + kz + '), ' + amplitude + ', ' + frequency.toFixed(6) + ', swell);').join('\n');
    const waveVertex = /* glsl */ `
  uniform vec4 track[${trailCount}];

  void addWave(vec2 p, vec2 k, float amp, float omega, inout vec3 value) {
    float phase = dot(p, k) - time * omega;
    value += amp * vec3(k * cos(phase), sin(phase));
  }
  vec3 displace(vec2 p) {
    vec3 swell = vec3(0.);
    ${waveCalls}
    vec2 hull = toHull(p - vessel.xy);
    float d = 4.48 - hull.y;
    float edge = abs(hull.x) - waveFront(d);
    float bow = smoothstep(-.4, 1.2, d) * (1. - smoothstep(4., 13., d));
    float amp = (.05 + .23 * drive) * bow;
    float ridge = exp(-edge * edge * 2.4) * amp;
    swell.z += ridge;
    vec2 along = vec2(sin(vessel.z), cos(vessel.z));
    vec2 across = vec2(along.y, -along.x);
    swell.xy -= 4.8 * edge * ridge * (sign(hull.x) * across + along * (d < 2.4 ? .82 : .32));
    return swell;
  }

  // Project onto the nearest segment of the actual stern path once per
  // vertex. Age and speed interpolate continuously down the wake.
  vec3 traceStern(vec2 p) {
    vec2 q = p + currentOffset;
    vec3 nearest = vec3(40., 36., 0.);
    if (length(p - vessel.xy) > 37.) return nearest;
    float travelled = 0.;
    float best = 1600.;
    for (int i = 0; i < ${trailCount - 1}; i++) {
      vec4 a = track[i], b = track[i+1];
      vec2 segment = b.xy - a.xy;
      float len2 = max(.000001, dot(segment, segment));
      float u = clamp(dot(q - a.xy, segment) / len2, 0., 1.);
      vec2 delta = q - a.xy - u * segment;
      float dist2 = dot(delta, delta);
      float len = i == 0 ? sqrt(len2) : ${spacing.toFixed(1)};
      if (dist2 < best) {
        best = dist2;
        vec2 stamp = mix(a.zw, b.zw, u);
        float age = max(time - stamp.x, 0.);
        nearest = vec3(sqrt(dist2), travelled + u * len, stamp.y * exp(-.3 * age));
      }
      travelled += len;
    }
    return nearest;
  }
`;
    const displacedPoint = /* glsl */ `
  vec3 wavePoint = position;
  vec2 seaXZ = (modelMatrix * vec4(position, 1.)).xz;
  vSwell = displace(seaXZ);
  vWake = traceStern(seaXZ);
  wavePoint.z += vSwell.z;
  mirrorCoord = modelMatrix * vec4(wavePoint, 1.);
`;
    const waterFragment = /* glsl */ `
  uniform float dusk;
  uniform float time;
  uniform float distortionScale;
  uniform vec3 sunDirection;
  uniform vec3 eye;
  uniform sampler2D normalSampler;
  uniform sampler2D mirrorSampler;
  varying vec4 mirrorCoord;
  varying vec4 worldPosition;
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <fog_pars_fragment>
  #include <logdepthbuf_pars_fragment>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>

  // Half-beam sampled from the actual model at its working waterline.
  float hullWidth(float z) {
    float w = 2.53;
    w -= .14 * clamp(-z - 1.5, 0., 1.25);
    w -= .34 * clamp(-z - 2.75, 0., 1.25);
    w -= 1.34 * max(-z - 4., 0.);
    w -= .17 * clamp(z - 1.25, 0., 1.25);
    w -= .61 * clamp(z - 2.5, 0., .9);
    w -= 1.08 * clamp(z - 3.4, 0., .6);
    w -= 2.44 * max(z - 4., 0.);
    return max(.035, w);
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = worldPosition.xz;
    vec2 advected = p + currentOffset;
    vec3 toEye = eye - worldPosition.xyz;
    float range = length(toEye);
    vec3 look = toEye / range;
    float nearWater = 1. - smoothstep(27., 110., range);

    // Interference between long swells, short wind waves and capillary ripples.
    vec4 a = texture2D(normalSampler, p * vec2(.032,.053) + time * vec2(.012,.032)) - .5;
    vec4 b = texture2D(normalSampler, mat2(.8,.6,-.6,.8) * advected * vec2(.096,.14)
                      + time * vec2(-.012,.04)) - .5;
    vec4 c = texture2D(normalSampler, advected * vec2(.286,.41) + time * vec2(.034,.053)) - .5;
    vec2 chop = .31 * a.xy + .17 * vec2(.8*b.x+.6*b.y, -.6*b.x+.8*b.y) + .087 * c.xy;
    vec2 slope = vSwell.xy + chop * (.38 + .62 * nearWater);
    vec3 normal = normalize(vec3(-slope.x, 1., -slope.y));
    float facing = clamp(dot(look, normal), 0., 1.);
    float fresnel = .035 + .86 * pow(1. - facing, 4.5);
    vec2 distortion = normal.xz * distortionScale * (.0025 + 1. / max(5., range));
    vec2 uv = mirrorCoord.xy / mirrorCoord.w + distortion;
    vec3 reflected = texture2D(mirrorSampler, clamp(uv, .002, .998)).rgb;

    float sun = dot(normal, sunDirection);
    float crest = clamp(.39 + .71*vSwell.z + 1.13*(sun-.48) + .25*a.z, .0, 1.);
    vec3 water = mix(vec3(.001,.058,.165),vec3(.001,.315,.38), crest);
    water += vec3(.0,.091,.118) * smoothstep(.04,.46,vSwell.z);
    float path = exp(-pow(abs(look.x+.315)*5.,1.4)) * (.18+crest*.8);
    water = mix(water,mix(vec3(.032,.064,.15),vec3(.64,.235,.084),path),dusk);
    float shadow = getShadowMask();
    vec3 lighting = mix(water * (.61 + .39 * shadow), reflected, .10 + .80*fresnel);
    vec3 halfVector = normalize(look + sunDirection);
    float glint = max(0., dot(normal, halfVector));
    vec3 sunTint = mix(vec3(1.,.97,.84), vec3(1.,.52,.22), dusk);
    lighting += sunTint * shadow * (.063*pow(glint,42.) + 1.8*pow(glint,1550.)) * nearWater;

    vec2 hull = toHull(p - vessel.xy);
    float w = abs(hull.x);
    float d = 4.46 - hull.y;
    float edge = w - hullWidth(hull.y);
    float contactZone = smoothstep(-4.98,-4.43,hull.y) * (1. - smoothstep(4.4,4.84,hull.y));
    float underHull = contactZone * (1. - smoothstep(.05,1.32,edge));
    lighting *= 1. - .32 * underHull;

    // Thin white edges break into small patches, then disperse into aerated
    // blue water. World-space advection leaves bubbles behind as the boat turns.
    float eddy = b.z + .52*a.w + .3*c.z;
    float grain = c.w + .44*b.w;
    float turbulence = .61*eddy + .25*grain;
    float wetEdge = edge + .61 * turbulence - .14 - vSwell.z*.36;
    float contact = contactZone * (1. - smoothstep(.05,.37+.25*drive,abs(wetEdge)));
    float bow = smoothstep(-.34,.22,d) * (1. - smoothstep(3.5,12.5,d));
    float wing = w - waveFront(d) + turbulence * (1. + max(0.,d)*.075);
    float bowLine = bow * exp(-abs(wing) * 2.05);
    float surge = bow * (1. - smoothstep(.05,1.16,abs(wing))) * smoothstep(-.5,.1,wetEdge);

    float behind = vWake.y;
    float ageFade = 1. - smoothstep(7.,25.,behind);
    float mist = vWake.z * smoothstep(.1,1.25,behind) * ageFade;
    float span = 1.2 + behind * .175;
    float disturbed = vWake.x + turbulence * (1.+behind*.12);
    float churn = mist * (1. - smoothstep(.05,span,disturbed));
    float ridge = (disturbed - 2.35 - .31*behind);
    float train = mist * exp(-abs(ridge) * .95);
    float ripple = waveFront(d) - w + turbulence*.72;
    float feathers = bow * exp(-.8 * abs(ripple)) * (.5+.5*cos(ripple*9. - .7*d));
    float bubbles = smoothstep(-.24,.37,grain + .62*eddy);
    float push = sqrt(drive);
    float white = contact * (.59+.24*push) + push * (bowLine*.99 + .49*surge)
                + .82*train + .78*churn;
    float foam = smoothstep(.08,1.,white * (.4 + 1.14*bubbles) + .08*grain);
    foam *= .74 + .26*bubbles;
    float air = clamp(white * .56 + .37*push*feathers + .32*churn, 0., .85);
    vec3 wash = mix(vec3(.03,.64,.72), vec3(.33,.39,.55),dusk);
    lighting = mix(lighting, wash, air);
    vec3 froth = mix(vec3(1.07,1.43,1.51),vec3(1.32,1.02,.83),dusk) * (.78+.22*shadow);
    gl_FragColor = vec4(mix(lighting, froth, foam),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;
    function createSky(panorama, route, onFrame) {
        panorama.wrapS = THREE.MirroredRepeatWrapping;
        panorama.colorSpace = THREE.SRGBColorSpace;
        const uniforms = { picture: { value: panorama }, wind: { value: 0 }, evening: { value: 0 } };
        const material = new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms,
            vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w * .99996;
      }`,
            fragmentShader: `
      varying vec3 vDirection;
      uniform sampler2D picture;
      uniform float wind,evening;
      void main() {
        vec3 d=normalize(vDirection);
        float a=atan(d.x,-d.z);
        float h=max(0.,asin(d.y));
        vec2 uv=vec2(.82+a*.69+wind,clamp(.012+h*2.55,0.,.995));
        vec3 day=texture2D(picture,uv).rgb;
        day=mix(day,vec3(.015,.25,.67),smoothstep(.32,.6,h));
        day=mix(vec3(.287,.83,.914),day,smoothstep(.0,.066,h));
        float lit=dot(day,vec3(.2126,.7152,.0722));
        vec3 dusk=mix(vec3(.061,.035,.26),vec3(1.,.34,.12),smoothstep(.20,.61,lit));
        dusk=mix(dusk,vec3(1.,.85,.49),smoothstep(.65,1.,lit));
        float q=distance(d,normalize(vec3(.115,.151,-1.)));
        dusk+=vec3(1.,.59,.18)*(.45*exp(-q*4.)+.8*exp(-q*11.)+1.6*(1.-smoothstep(.044,.047,q)));
        dusk=mix(vec3(.98,.5,.36),dusk,smoothstep(.0,.055,h));
        vec3 c=mix(day,dusk,evening);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
        });
        const dome = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), material);
        dome.frustumCulled = false;
        dome.renderOrder = -50;
        onFrame(() => {
            uniforms.wind.value = route.time * 0.0016;
            uniforms.evening.value = route.sunset;
        });
        return dome;
    }
    function createOcean(mobile, route, trail) {
        const size = 256;
        const bytes = wavePixels(size);
        const normals = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
        normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
        normals.magFilter = THREE.LinearFilter;
        normals.minFilter = THREE.LinearMipmapLinearFilter;
        normals.generateMipmaps = true;
        normals.needsUpdate = true;
        // Concentrate the tessellation around the waterline and track the vessel.
        const n = mobile ? 116 : 192;
        const plane = new THREE.PlaneGeometry(2, 2, n, n);
        const a = plane.attributes.position;
        const stretch = (x) => x * 31 + Math.pow(x, 5) * 593;
        for (let i = 0; i < a.count; i++)
            a.setXY(i, stretch(a.getX(i)), stretch(a.getY(i)));
        const sea = new Water(plane, {
            textureWidth: mobile ? 384 : 768,
            textureHeight: mobile ? 384 : 768,
            waterNormals: normals,
            sunDirection: new THREE.Vector3(-0.95, 0.48, -0.34).normalize(),
            sunColor: 0xfff6d6,
            waterColor: 0x0095b1,
            distortionScale: 3.8,
            fog: true,
        });
        sea.rotation.x = -Math.PI / 2;
        sea.position.y = meanLevel;
        const mat = sea.material;
        mat.uniforms.vessel = { value: new THREE.Vector3() };
        mat.uniforms.currentOffset = { value: new THREE.Vector2() };
        mat.uniforms.track = { value: trail.data };
        mat.uniforms.drive = { value: 0 };
        mat.uniforms.dusk = { value: 0 };
        // Retain Three's planar reflection pass and projected mirror coordinates.
        mat.vertexShader = seaVaryings + mat.vertexShader
            .replace('void main() {', waveVertex + '\nvoid main() {')
            .replace('mirrorCoord = modelMatrix * vec4( position, 1.0 );', displacedPoint)
            .replace('modelViewMatrix * vec4( position, 1.0 )', 'modelViewMatrix * vec4( wavePoint, 1.0 )');
        mat.fragmentShader = seaVaryings + waterFragment;
        function advance() {
            trail.sample(route);
            sea.position.x = route.x;
            sea.position.z = route.z;
            const uniforms = sea.material.uniforms;
            uniforms.time.value = route.time;
            uniforms.vessel.value.set(route.x, route.z, route.yaw);
            uniforms.currentOffset.value.set(route.flowX, route.flowZ);
            uniforms.drive.value = route.speed;
            uniforms.dusk.value = route.sunset;
        }
        return { object: sea, advance };
    }
    function createSpray(mobile) {
        const capacity = mobile ? 160 : 368;
        const drops = Array.from({ length: capacity }, () => ({
            x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0, diameter: 0, alpha: 0,
        }));
        const position = new T.Float32BufferAttribute(capacity * 3, 3).setUsage(T.DynamicDrawUsage);
        const appearance = new T.Float32BufferAttribute(capacity * 2, 2).setUsage(T.DynamicDrawUsage);
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', position);
        geometry.setAttribute('mist', appearance);
        geometry.setDrawRange(0, 0);
        const uniforms = { pixels: { value: 1 }, evening: { value: 0 } };
        let seed = 712, cursor = 0, carry = 0;
        const random = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        let lastTime = 0, lastX = 0, lastZ = 0;
        function advance(route, height) {
            const { x, z, time, yaw, speed, heave } = route;
            const dt = time - lastTime;
            const dx = x - lastX, dz = z - lastZ;
            const distance = Math.hypot(dx, dz);
            uniforms.pixels.value = height * 0.5;
            uniforms.evening.value = route.sunset;
            if (dt <= 0 && distance === 0)
                return;
            // A paused jump between ports shouldn't transport spray to the new location.
            if (!lastTime || dt <= 0 || distance > 12) {
                for (const drop of drops)
                    drop.life = 0;
                geometry.setDrawRange(0, 0);
            }
            lastTime = time;
            lastX = x;
            lastZ = z;
            if (dt <= 0)
                return;
            // Keep airborne drops in world axes even as the bow turns. Limit apparent
            // water speed during the accelerated journey on a navigation-link click.
            const travel = Math.min(1, 12 * dt / Math.max(distance, 0.0001));
            const impact = Math.max(0, Math.sin(4.3 * time + 1.2 * Math.sin(time * 1.7))) ** 3;
            const rate = (mobile ? 165 : 385) * speed ** 1.7 * (0.61 + impact * 1.28);
            carry += dt * rate;
            const sin = Math.sin(yaw), cos = Math.cos(yaw);
            while (carry >= 1) {
                carry--;
                const drop = drops[cursor];
                cursor = (cursor + 1) % capacity;
                const side = random() < 0.5 ? -1 : 1;
                // Fit the taper of the GLB's forward waterline from z=2.4 to z=4.15.
                const u = random() * 1.75;
                const across = side * (2.53 - 0.35 * u - 0.26 * u * u + random() * 0.18);
                const along = 2.4 + u;
                const lateral = side * (1.25 + (1.3 + random() * 2.1) * speed);
                const aft = 0.55 + random() * 1.85;
                const age = -random() * dt;
                drop.age = age;
                drop.x = cos * across + sin * along - dx * travel * age / dt;
                drop.y = heave + 0.045 + random() * 0.055;
                drop.z = cos * along - sin * across - dz * travel * age / dt;
                drop.vx = cos * lateral - sin * aft;
                drop.vz = -sin * lateral - cos * aft;
                drop.vy = 0.8 + speed * (0.6 + random() * 2.25 + impact * 0.6);
                drop.life = 2 * drop.vy / 9.81;
                drop.diameter = 0.033 + random() ** 2 * 0.079;
                drop.alpha = (0.55 + speed * 0.45) * (0.48 + 0.52 * random());
            }
            let count = 0;
            for (const drop of drops) {
                if (drop.age >= drop.life)
                    continue;
                const elapsed = Math.min(dt, dt + drop.age);
                drop.age += dt;
                if (drop.age >= drop.life)
                    continue;
                drop.x += drop.vx * elapsed - dx * travel;
                drop.z += drop.vz * elapsed - dz * travel;
                const a = drop.age;
                const fade = Math.min(1, a * 28, (drop.life - a) * 12);
                position.setXYZ(count, x + drop.x, drop.y + a * (drop.vy - 4.905 * a), z + drop.z);
                appearance.setXY(count, drop.diameter, drop.alpha * fade);
                count++;
            }
            geometry.setDrawRange(0, count);
            if (count)
                position.needsUpdate = appearance.needsUpdate = true;
        }
        return { geometry, uniforms, advance };
    }
    function createDrops(mobile) {
        const spray = createSpray(mobile);
        const material = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, uniforms: spray.uniforms,
            vertexShader: `
          attribute vec2 mist;
          uniform float pixels;
          varying float opacity;
          void main(){
            vec4 view = modelViewMatrix * vec4(position, 1.);
            gl_Position = projectionMatrix * view;
            gl_PointSize = clamp(mist.x * pixels * projectionMatrix[1][1] / -view.z, 1., 8.);
            opacity = mist.y;
          }
        `,
            fragmentShader: `
          uniform float evening;
          varying float opacity;
          void main(){
            vec2 d = gl_PointCoord * 2. - 1.;
            float alpha = (1. - smoothstep(.05, 1., dot(d,d))) * opacity;
            gl_FragColor = vec4(mix(vec3(1.3,1.8,2.), vec3(1.7,1.1,.7), evening), alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
        });
        const object = new THREE.Points(spray.geometry, material);
        object.frustumCulled = false;
        return { object, advance: spray.advance };
    }
    // Mesh density, mirror resolution and spray count adapt on mobile. Keep the
    // wake history intact when the screen rotates across the mobile breakpoint.
    function addOcean({ scene, route, view, gl, onFrame }) {
        const trail = new SternTrack();
        const levels = new Map();
        let previous;
        function adapt() {
            let next = levels.get(view.mobile);
            if (!next) {
                next = {
                    water: createOcean(view.mobile, route, trail),
                    drops: createDrops(view.mobile)
                };
                levels.set(view.mobile, next);
            }
            if (next === previous)
                return;
            if (previous)
                scene.remove(previous.water.object, previous.drops.object);
            scene.add(next.water.object, next.drops.object);
            previous = next;
        }
        adapt();
        onFrame(() => {
            adapt();
            previous.water.advance();
            previous.drops.advance(route, gl.domElement.height);
        });
    }
    Object.assign(window.Voyage3D, { createSky, addOcean });
})();
