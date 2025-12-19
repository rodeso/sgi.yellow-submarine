import * as THREE from 'three';

class MySandPuff {
    constructor({ scene, position = new THREE.Vector3(), count = 140, radius = 0.35, speed = 1.6, gravity = -3.5, lifetime = 1.6, floorY = 0 } = {}) {
        this.scene = scene;
        this.count = count;
        this.gravity = gravity;
        this.floorY = floorY;
        this.totalLifetime = lifetime + 0.5;
        this.age = 0;
        this.isFinished = false;

        this.positions = new Float32Array(this.count * 3);
        this.velocities = new Float32Array(this.count * 3);
        this.ages = new Float32Array(this.count);
        this.lifetimes = new Float32Array(this.count);

        this.geometry = new THREE.BufferGeometry();
        this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

        this.material = new THREE.PointsMaterial({
            size: 0.041,
            map: MySandPuff._buildSprite(),
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            blending: THREE.NormalBlending,
            color: new THREE.Color(0x997755),
            sizeAttenuation: true
        });

        this.points = new THREE.Points(this.geometry, this.material);
        this.points.frustumCulled = false;
        if (this.scene) this.scene.add(this.points);

        this._seedParticles(position, radius, speed, lifetime);
    }

    static _buildSprite() {
        // Cache shared sprite texture so multiple sand puffs reuse the same GPU resource
        if (MySandPuff._sharedSprite) return MySandPuff._sharedSprite;
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.1, size * 0.5, size * 0.5, size * 0.5);
        grad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
        grad.addColorStop(0.35, 'rgba(234,218,190,0.7)');
        grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipMapLinearFilter;
        tex.generateMipmaps = true;
        MySandPuff._sharedSprite = tex;
        return tex;
    }

    _seedParticles(origin, radius, speed, lifetime) {
        const base = origin.clone();
        const upBias = new THREE.Vector3(0, 0.25, 0);
        for (let i = 0; i < this.count; i++) {
            const dir = this._sampleHemisphere().add(upBias).normalize();
            const velMag = speed * (0.55 + Math.random() * 0.75);
            const idx = i * 3;
            this.velocities[idx] = dir.x * velMag + (Math.random() - 0.5) * 0.3;
            this.velocities[idx + 1] = dir.y * velMag + Math.random() * 0.25;
            this.velocities[idx + 2] = dir.z * velMag + (Math.random() - 0.5) * 0.3;

            const offset = this._sampleDisc(radius);
            this.positions[idx] = base.x + offset.x;
            this.positions[idx + 1] = base.y + Math.random() * 0.08;
            this.positions[idx + 2] = base.z + offset.z;

            this.ages[i] = 0;
            this.lifetimes[i] = lifetime * (0.7 + Math.random() * 0.6);
        }
    }

    _sampleDisc(radius) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * radius;
        return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
    }

    _sampleHemisphere() {
        const v = new THREE.Vector3();
        do {
            v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
        } while (v.lengthSq() < 1e-4 || v.lengthSq() > 1);
        if (v.y < 0) v.y = -v.y;
        v.normalize();
        v.y = Math.max(0.35, v.y);
        return v;
    }

    update(delta) {
        if (this.isFinished || !this.points) return;
        this.age += delta;

        let alive = 0;
        for (let i = 0; i < this.count; i++) {
            if (this.ages[i] >= this.lifetimes[i]) continue;

            const idx = i * 3;
            this.velocities[idx + 1] += this.gravity * delta;
            this.positions[idx] += this.velocities[idx] * delta;
            this.positions[idx + 1] += this.velocities[idx + 1] * delta;
            this.positions[idx + 2] += this.velocities[idx + 2] * delta;

            if (this.positions[idx + 1] <= this.floorY) {
                this.positions[idx + 1] = this.floorY;
                this.velocities[idx + 1] *= -0.18;
                this.velocities[idx] *= 0.65;
                this.velocities[idx + 2] *= 0.65;
            }

            this.velocities[idx] *= 0.992;
            this.velocities[idx + 2] *= 0.992;

            this.ages[i] += delta;
            alive++;
        }

        this.geometry.attributes.position.needsUpdate = true;
        const fade = Math.max(0, 1 - this.age / this.totalLifetime);
        this.material.opacity = 0.85 * fade;

        if (alive === 0 || this.age >= this.totalLifetime) {
            this.isFinished = true;
        }
    }

    dispose() {
        if (this.scene && this.points && this.points.parent === this.scene) {
            this.scene.remove(this.points);
        }
        if (this.geometry) this.geometry.dispose();
        if (this.material && this.material.map && this.material.map !== MySandPuff._sharedSprite) this.material.map.dispose();
        if (this.material) this.material.dispose();
        this.points = null;
        this.geometry = null;
        this.material = null;
        this.scene = null;
    }
}

export { MySandPuff };
