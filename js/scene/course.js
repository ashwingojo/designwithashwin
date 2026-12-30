(() => {
    "use strict";
    const T = THREE;
    const { clamp, lerp, smoothstep } = T.MathUtils;
    const { floatShip } = Voyage3D;
    const turnSeconds = 0.97;
    const radius = 1.38;
    // Progress is the distance requested by scrolling. While the rudder is
    // over, let the bow come round before spending that distance on the route.
    class Helm {
        phase = 0;
        destination = 0;
        lastRequest;
        progress = 0;
        angle = 0;
        turn = 0;
        across = 0;
        along = 0;
        steer(target, dt, motion, faceOutAtHome = false) {
            if (this.lastRequest === undefined)
                this.progress = target;
            const change = target - (this.lastRequest ?? target);
            this.lastRequest = target;
            const gap = target - this.progress;
            // Measure against the rendered position. A few pixels of trackpad noise
            // or a section reflow should not swing the ship through another half turn.
            const intent = Math.abs(gap) > 0.0015 ? gap : change;
            if (Math.abs(intent) > 0.0015)
                this.destination = intent < 0 ? 1 : 0;
            // Finish the return leg bow-first. Once stationary at Foosha, swing
            // back out into the channel so Home has the same view from either route.
            const moored = faceOutAtHome && target === 0 && (!motion || Math.abs(gap) < 0.0005);
            if (moored) {
                this.destination = 0;
                this.progress = 0;
            }
            if (!motion) {
                this.phase = this.destination;
                this.progress = target;
            }
            else if (moored && this.phase <= 1) {
                this.phase = Math.max(0, this.phase - dt / turnSeconds);
            }
            else if (this.phase !== this.destination) {
                // If the visitor changes their mind before the bow reaches broadside,
                // ease back onto the original course instead of making a full circle.
                const start = Math.floor(this.phase);
                const correction = this.destination === start && this.phase - start < 0.5;
                const step = dt / turnSeconds;
                this.phase = correction
                    ? Math.max(start, this.phase - step)
                    : Math.min(start + 1, this.phase + step) % 2;
            }
            const half = Math.floor(this.phase);
            const fraction = this.phase - half;
            this.angle = Math.PI * (half + smoothstep(fraction, 0, 1));
            this.turn = Math.sin(Math.PI * fraction);
            this.across = radius * (1 - Math.cos(this.angle));
            this.along = radius * Math.sin(this.angle);
            const facing = Math.cos(this.angle) * Math.sign(gap);
            const throttle = smoothstep(facing, 0.88, 1);
            if (motion && !moored && throttle > 0) {
                this.progress = lerp(this.progress, target, 1 - Math.exp(-dt * 7.2 * throttle));
            }
        }
    }
    const ports = ['home', 'about', 'skills', 'experience', 'projects', 'contact'].map(id => ({ id }));
    const span = 92;
    const knots = ports.map((_, i) => i);
    const skillsStop = ports.findIndex(({ id }) => id === 'skills');
    const bend = (2 * Math.PI) / span;
    const channelX = (z) => 3 + Math.sin(z * bend) * 2.4;
    // The island and its berth use one position along the shipping channel.
    // The scale is uniform so a harbor retains its proportions from each angle.
    const shores = {
        home: { coast: 24, scale: 0.435 },
        about: { coast: 35, scale: 0.411 },
        skills: { coast: 35, scale: 0.468 },
        experience: { coast: 36, scale: 0.445 },
        projects: { coast: 36, scale: 0.427 },
        contact: { coast: 39, scale: 0.43 },
    };
    const harbors = ports.map(({ id }, i) => {
        const { coast, scale } = shores[id];
        const berthZ = i * span;
        return {
            id, coast, scale, berthZ,
            x: channelX(berthZ) - coast,
            z: berthZ - (id === 'home' ? 14 : 5),
            angle: id === 'home' ? 0.82 : 1.1,
        };
    });
    function between(table, position) {
        const index = clamp(Math.floor(position), 0, table.length - 2);
        return lerp(table[index], table[index + 1], smoothstep(position - index, 0.06, 0.94));
    }
    // The helm integrates the scroll target. The camera and the entire world
    // read the same damped position before lighting, water and spray update.
    function createCourse({ route, view, size, camera, signal }) {
        const cursor = { x: 0, y: 0 };
        const aim = new T.Vector3();
        const wheel = new Helm();
        const h = { focus: 0, skill: 0, dock: -1 };
        window.addEventListener('pointermove', e => {
            if (e.pointerType === 'mouse') {
                cursor.x = e.clientX / window.innerWidth - .5;
                cursor.y = e.clientY / window.innerHeight - .5;
            }
        }, { passive: true, signal });
        return function navigate(delta) {
            const { motion, progress, mobile } = view;
            const dt = Math.min(delta, 0.066);
            wheel.steer(progress, dt, motion, !view.focus);
            const rate = motion ? 1 - Math.exp(-dt * 7.2) : 1;
            const responsive = motion ? 1 - Math.exp(-dt * 3.7) : 1;
            route.p = wheel.progress;
            route.turn = wheel.turn;
            if (motion)
                route.time += dt;
            route.intro = motion ? 1 - Math.exp(-route.time / 1.6) : 1;
            route.orbit = lerp(route.orbit, view.pan, rate);
            h.focus = lerp(h.focus, view.focus ? 1 : 0, responsive);
            h.skill = lerp(h.skill, view.skill, responsive);
            const focus = h.focus;
            const p = route.p * (ports.length - 1);
            const sailed = between(knots, p);
            const start = 1 - smoothstep(Math.abs(p), 0.02, 0.72);
            const sideTrip = between([0, -40, -105], -p);
            const z = p < 0 ? between([0, -34, -51], -p) : (sailed * 0.75 + p * 0.25) * span;
            const tangent = Math.atan(2.4 * bend * Math.cos(z * bend)) + 0.57 * start;
            const sin = Math.sin(tangent), cos = Math.cos(tangent);
            const lastX = route.x, lastZ = route.z;
            route.x = sideTrip + channelX(z) + cos * wheel.across + sin * wheel.along;
            route.z = z - sin * wheel.across + cos * wheel.along;
            route.yaw = tangent + wheel.angle;
            route.sunset = smoothstep(p, 3.93, 4.97);
            floatShip(route, Math.hypot(route.x - lastX, route.z - lastZ), dt, motion, start);
            // Test the rendered hull, after camera damping, against the port's actual
            // mooring. A wider exit radius absorbs small scroll reversals and waves.
            const port = Math.round(route.z / span);
            const stop = harbors[port];
            const radius = port === h.dock ? 18 : 11;
            const near = stop && Math.hypot(route.x - (stop.x + stop.coast), route.z - stop.berthZ) <= radius;
            const dock = !view.focus && near ? port : -1;
            if (dock !== h.dock) {
                h.dock = dock;
                view.onArrival(dock);
            }
            const aspect = size.width / Math.max(1, size.height);
            const portrait = 1 - smoothstep(aspect, 0.97, 1.3);
            const slim = 1 - smoothstep(aspect, 0.47, 0.88);
            const heroPortrait = aspect <= 10 / 11 || (mobile && aspect < 1);
            const intro = (1 - route.intro) * start;
            const skillFocus = (1 - smoothstep(Math.abs(p - skillsStop), 0.05, 0.48)) * (1 - focus);
            const sweep = skillFocus * between([0, -0.04, 0.025, -0.012, -0.024, 0.034], h.skill);
            const pointerX = motion ? cursor.x : 0;
            const pointerY = motion ? cursor.y : 0;
            const transit = smoothstep(Math.abs(route.z / span - port), 0.09, 0.4);
            // Look across the channel from the bow quarter. The island enters from
            // the left as we sail forward. Portrait stacks the island over the hull.
            const side = smoothstep(-p, 0, 1);
            const wide = smoothstep(aspect, 1.65, 2.7);
            const short = 1 - smoothstep(size.height, 600, 780);
            const finale = smoothstep(p, 4.45, 4.95);
            const landscapePhone = (1 - smoothstep(size.height, 450, 620)) * smoothstep(aspect, 1.25, 1.85);
            const portYaw = clamp(1.61 - aspect * 0.435 + slim * 0.044 + 0.21 * landscapePhone, 0.64, 1.466);
            const turn = port > 0
                ? Math.atan2(stop.z - route.z, stop.coast) *
                    (1 - smoothstep(Math.abs(stop.berthZ - route.z), 12, span * 0.49))
                : 0;
            // Frame the lion and main sail against open sky, with Foosha to starboard.
            const homeYaw = heroPortrait ? 1.24 - 0.045 * slim : 1.374 + 0.075 * wide - 0.079 * portrait;
            let yaw = lerp(portYaw + turn + sweep + 0.08 * transit, homeYaw, start) + pointerX * 0.023;
            const inbound = 0.5 * (1 - Math.cos(wheel.angle));
            yaw += inbound * (1 - start) * 0.12 * (1 - portrait);
            const tower = 1 - smoothstep(Math.abs(p - skillsStop), 0.12, 0.45);
            const portPitch = 0.231 + tower * 0.011 - 0.042 * portrait + slim * (0.066 + 0.095 * finale) - 0.04 * transit;
            let pitch = lerp(portPitch, heroPortrait ? 0.28 : 0.175, start) + pointerY * 0.015 + 0.1 * intro;
            const launchRange = heroPortrait
                ? 33.1 + slim * 5.4 + Math.max(0, 0.46 - aspect) * 90
                : 25.25 + Math.max(0, 1.66 - aspect) * 21 + landscapePhone * 3;
            let range = lerp(24.7 + portrait * 13.3 + slim * 7 + Math.max(0, 0.45 - aspect) * 88 - wide * 0.85 + short * 3, launchRange, start) +
                intro * 4;
            let frameX = lerp(0.707 - 0.09 * portrait - 0.078 * slim - 0.035 * wide + 0.043 * landscapePhone, heroPortrait ? 0.437 : 0.693 + 0.016 * portrait - 0.017 * wide, start);
            let frameY = lerp(0.499 - 0.106 * portrait + slim * (0.011 + finale * 0.034) + transit * 0.045, 
            // Lift the scene above the bottom-aligned introduction on tall screens.
            heroPortrait ? 0.425 + 0.018 * slim : 0.52 - 0.034 * landscapePhone, start);
            // The optional free-look view removes the reading space, while retaining
            // the original orbit controls and the two side trips on the map.
            const exploreRange = lerp(27 + 14 * portrait + slim * 4, 25 + 15 * portrait, start);
            range = lerp(range, exploreRange, focus);
            pitch = lerp(pitch, 0.18 + portrait * 0.045, focus);
            yaw = lerp(yaw, lerp(portYaw + turn, heroPortrait ? 0.81 : 0.51, start), focus) + route.orbit * focus;
            frameX = lerp(frameX, lerp(0.655 - slim * 0.135, 0.5, start), focus);
            frameY = lerp(frameY, 0.535 - 0.043 * slim, focus);
            const height = 5.25 + Math.sin(route.time * 0.34) * 0.065;
            aim.set(route.x, height, route.z);
            if (side > 0) {
                aim.x = lerp(aim.x, sideTrip + 6, side);
                aim.y = lerp(aim.y, 7.4, side);
                frameX = lerp(frameX, 0.5, side);
                frameY = lerp(frameY, 0.51, side);
                yaw = lerp(yaw, -0.29 + route.orbit, side);
                range = lerp(range, 42 + portrait * 16, side);
            }
            const radial = range * Math.cos(pitch);
            camera.position.set(aim.x + Math.sin(yaw) * radial, height + range * Math.sin(pitch), aim.z + Math.cos(yaw) * radial);
            camera.lookAt(aim);
            // An off-axis frustum leaves the entire canvas at native viewport size.
            // Moving the optical center avoids stretching or cutting off the bow.
            const cam = camera;
            const fov = lerp(41, 43, portrait);
            const x = (0.5 - frameX) * size.width;
            const y = (0.5 - frameY) * size.height;
            if (!cam.view ||
                cam.view.fullWidth !== size.width ||
                cam.view.fullHeight !== size.height ||
                cam.view.offsetX !== x ||
                cam.view.offsetY !== y ||
                cam.fov !== fov) {
                cam.fov = fov;
                cam.setViewOffset(size.width, size.height, x, y, size.width, size.height);
            }
        };
    }
    Object.assign(window.Voyage3D, { createCourse, harbors, Helm });
})();
