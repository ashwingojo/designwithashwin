(() => {
    "use strict";
    // Wave vectors in radians per world unit. The same spectrum drives the
    // water vertices and the five buoyancy samples on the ship.
    const swells = [
        [-0.16, -0.245, 0.176],
        [0.321, -0.176, 0.109],
        [-0.542, 0.32, 0.061],
        [0.21, -0.862, 0.037],
        [-1.18, -0.44, 0.018],
    ].map(([kx, kz, amplitude]) => ({
        kx, kz, amplitude, frequency: Math.sqrt(9.81 * Math.hypot(kx, kz)),
    }));
    const meanLevel = 0.06;
    function waterLevel(x, z, t) {
        let y = meanLevel;
        for (const w of swells) {
            y += w.amplitude * Math.sin(x * w.kx + z * w.kz - t * w.frequency);
        }
        return y;
    }
    const stillWater = {
        heave: meanLevel, pitch: 0, roll: 0, speed: 0, flowX: 0, flowZ: 0,
    };
    function floatShip(ship, travelled, dt, motion, home) {
        const { x, z, time, yaw, turn } = ship;
        const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
        const fresh = time <= dt || !motion;
        if (!motion && travelled < 1e-6 && time > 0)
            return;
        // A modest current passes the opening shot. Away from home the boat
        // settles at its berth. Fast scroll jumps can't produce unbounded spray.
        const idle = 0.035 + home * 0.245;
        const drive = fresh ? idle : idle + (1 - idle) * Math.tanh(travelled / (Math.max(dt, 0.001) * 27));
        const target = drive * (1 - turn * 0.78);
        const ease = (rate) => fresh ? 1 : 1 - Math.exp(-dt * rate);
        ship.speed += (target - ship.speed) * ease(target > ship.speed ? 7.5 : 2.25);
        if (motion) {
            const current = (0.16 + home * 1.1) * dt;
            ship.flowX += forwardX * current;
            ship.flowZ += forwardZ * current;
        }
        const centre = waterLevel(x, z, time);
        const fore = waterLevel(x + 3.55 * forwardX, z + 3.55 * forwardZ, time);
        const aft = waterLevel(x - 3.55 * forwardX, z - 3.55 * forwardZ, time);
        const right = waterLevel(x + 2.02 * forwardZ, z - 2.02 * forwardX, time);
        const left = waterLevel(x - 2.02 * forwardZ, z + 2.02 * forwardX, time);
        const waterline = (2 * centre + fore + aft + right + left) / 6;
        const pitch = Math.atan2(aft - fore, 7.1) * 0.78 - 0.016 * ship.speed;
        const roll = Math.atan2(right - left, 4.04) * 0.9 - turn * 0.054;
        // Soften the high frequency encounter waves during long jumps between islands.
        ship.heave += (waterline - ship.heave) * ease(6 - 2 * ship.speed);
        ship.pitch += (pitch - ship.pitch) * ease(3.8);
        ship.roll += (roll - ship.roll) * ease(3.3);
    }
    // History is stored in water coordinates. A turn therefore leaves an arc
    // of churned water astern instead of swinging the entire wake with the bow.
    const trailCount = 15;
    const spacing = 2;
    class SternTrack {
        data = new Float32Array(4 * trailCount);
        initialized = false;
        previousTime = -1;
        sample(ship) {
            const points = this.data;
            const sx = Math.sin(ship.yaw), sz = Math.cos(ship.yaw);
            const x = ship.x + ship.flowX - 3.5 * sx;
            const z = ship.z + ship.flowZ - 3.5 * sz;
            const moved = Math.hypot(x - points[0], z - points[1]);
            const dt = ship.time - this.previousTime;
            this.previousTime = ship.time;
            if (!this.initialized || moved > spacing * trailCount || (dt === 0 && moved > 0.001)) {
                for (let i = 1; i < trailCount; i++) {
                    const d = (i - 1) * spacing;
                    points.set([x - d * sx, z - d * sz, ship.time - d * 0.33, ship.speed], i * 4);
                }
                this.initialized = true;
            }
            else {
                const dx = x - points[4], dz = z - points[5];
                const length = Math.hypot(dx, dz);
                const ox = points[4], oz = points[5];
                // Fill gaps even when a scroll gesture covers multiple sample intervals.
                for (let d = spacing; d <= length; d += spacing) {
                    points.copyWithin(8, 4, points.length - 4);
                    points[4] = ox + dx * d / length;
                    points[5] = oz + dz * d / length;
                    points[6] = ship.time;
                    points[7] = ship.speed;
                }
            }
            points[0] = x;
            points[1] = z;
            points[2] = ship.time;
            points[3] = ship.speed;
        }
    }
    window.Voyage3D = { waterLevel, floatShip, stillWater, SternTrack, spacing, meanLevel, trailCount, swells };
})();
