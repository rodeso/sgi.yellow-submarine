import * as THREE from 'three';

/**
 * MyMarineSnow: slow-falling organic particles with gentle horizontal meandering
 * Particles recycle when they reach the seabed
 */
class MyMarineSnow {
    constructor({ scene, areaSize = 20, height = 12, floorY = 0, count = 800 } = {}) {
        this.scene = scene;
        this.areaSize = areaSize;
        this.height = height;
        this.floorY = floorY;
        this.count = count;

        this.positions = new Float32Array(count * 3);
        this.velocities = new Float32Array(count * 3);
        this.ages = new Float32Array(count);
        this.phases = new Float32Array(count);

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

        const material = new THREE.PointsMaterial({
            size: 0.08,
            map: MyMarineSnow._buildSprite(),
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
            blending: THREE.NormalBlending,
            color: new THREE.Color(0xd4d4d0),
            sizeAttenuation: true
        });

        this.points = new THREE.Points(geometry, material);
        this.points.frustumCulled = false;
        if (this.scene) this.scene.add(this.points);

        this._initializeParticles();
    }

    static _buildSprite() {
        // Cache shared sprite texture so multiple marine snow instances reuse the same GPU resource
        if (MyMarineSnow._sharedSprite) return MyMarineSnow._sharedSprite;
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.05, size * 0.5, size * 0.5, size * 0.5);
        grad.addColorStop(0.0, 'rgba(255,255,255,0.9)');
        grad.addColorStop(0.5, 'rgba(220,220,210,0.7)');
        grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipMapLinearFilter;
        tex.generateMipmaps = true;
        MyMarineSnow._sharedSprite = tex;
        return tex;
    }

    _initializeParticles() {
        for (let i = 0; i < this.count; i++) {
            this._resetParticle(i);
        }
    }

    _resetParticle(i) {
        const idx = i * 3;
        const x = (Math.random() * 2 - 1) * (this.areaSize / 2);
        const y = this.floorY + this.height * (0.2 + Math.random() * 0.8);
        const z = (Math.random() * 2 - 1) * (this.areaSize / 2);

        this.positions[idx] = x;
        this.positions[idx + 1] = y;
        this.positions[idx + 2] = z;

        const fallSpeed = 0.08 + Math.random() * 0.12;
        this.velocities[idx] = 0;
        this.velocities[idx + 1] = -fallSpeed;
        this.velocities[idx + 2] = 0;

        this.ages[i] = 0;
        this.phases[i] = Math.random() * Math.PI * 2;
    }

    update(delta) {
        if (!this.points || !this.scene) return;

        for (let i = 0; i < this.count; i++) {
            const idx = i * 3;
            const phase = this.phases[i];

            this.velocities[idx + 1] -= 0.001 * delta;

            this.positions[idx] += this.velocities[idx] * delta;
            this.positions[idx + 1] += this.velocities[idx + 1] * delta;
            this.positions[idx + 2] += this.velocities[idx + 2] * delta;

            this.ages[i] += delta;
            const meander = Math.sin(this.ages[i] * 0.3 + phase) * 0.02 + Math.cos(this.ages[i] * 0.2 + phase + 1.3) * 0.015;
            this.velocities[idx] = meander;
            this.velocities[idx + 2] = Math.cos(this.ages[i] * 0.25 + phase) * 0.02;

            if (this.positions[idx + 1] <= this.floorY) {
                this._resetParticle(i);
            }
        }

        this.points.geometry.attributes.position.needsUpdate = true;
    }

    dispose() {
        if (this.scene && this.points && this.points.parent === this.scene) {
            this.scene.remove(this.points);
        }
        if (this.points && this.points.geometry) this.points.geometry.dispose();
        if (this.points && this.points.material) {
            if (this.points.material.map && this.points.material.map !== MyMarineSnow._sharedSprite) this.points.material.map.dispose();
            this.points.material.dispose();
        }
        this.points = null;
        this.scene = null;
    }
}

export { MyMarineSnow };
