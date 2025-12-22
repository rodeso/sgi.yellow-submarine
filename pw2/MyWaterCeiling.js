import * as THREE from 'three';
import { WaterCeilingShader } from './shaders/WaterCeilingShader.js';

class MyWaterCeiling {
    constructor(app, options = {}) {
        this.app = app;
        this.size = options.size !== undefined ? options.size : 20;
        this.segments = options.segments !== undefined ? options.segments : 64;
        this.color = options.color !== undefined ? new THREE.Color(options.color) : new THREE.Color(0x76c7ff);
        this.opacity = options.opacity !== undefined ? options.opacity : 0.6;
        // smaller, subtler waves by default
        this.waveAmp = options.waveAmp !== undefined ? options.waveAmp : 0.3;
        this.waveFreq = options.waveFreq !== undefined ? options.waveFreq : 1.2;
        this.speed = options.speed !== undefined ? options.speed : 0.4;
        this.lightDir = options.lightDir !== undefined ? new THREE.Vector3().copy(options.lightDir) : new THREE.Vector3(0,1,0);
        this.waveScale = options.waveScale !== undefined ? options.waveScale : (this.size / 2);

        this.mesh = null;
    }

    createMesh(y) {
        const geo = new THREE.PlaneGeometry(this.size, this.size, this.segments, this.segments);
        const mat = new THREE.ShaderMaterial({
            uniforms: THREE.UniformsUtils.clone(WaterCeilingShader.uniforms),
            vertexShader: WaterCeilingShader.vertexShader,
            fragmentShader: WaterCeilingShader.fragmentShader,
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false
        });

        // Main deep color (from options or default)
        mat.uniforms.color.value = this.color;
        
        // NEW: Lighter color for wave tips (Cyan/White mix)
        // This creates the contrast that makes the waves visible
        mat.uniforms.colorShallow.value = new THREE.Color(0xaaddff); 

        mat.uniforms.opacity.value = this.opacity;
        mat.uniforms.waveAmp.value = this.waveAmp;
        mat.uniforms.waveFreq.value = this.waveFreq;
        mat.uniforms.speed.value = this.speed;
        mat.uniforms.waveScale.value = this.waveScale;

        // Ensure shininess is high for water
        if(mat.uniforms.shininess) mat.uniforms.shininess.value = 80.0;

        if (mat.uniforms.lightDir && mat.uniforms.lightDir.value && typeof mat.uniforms.lightDir.value.copy === 'function') {
            mat.uniforms.lightDir.value.copy(this.lightDir).normalize();
        } else {
            mat.uniforms.lightDir.value = new THREE.Vector3().copy(this.lightDir).normalize();
        }

        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = Math.PI / 2; // face downward
        mesh.position.y = y;
        mesh.receiveShadow = false;
        mesh.castShadow = false;
        
        // Depth material setup (kept same as your original)
        try {
            const depthMat = new THREE.ShaderMaterial({
                uniforms: mat.uniforms,
                vertexShader: WaterCeilingShader.vertexShader,
                fragmentShader: /* glsl */`void main(){ gl_FragColor = vec4(1.0); }`,
                depthWrite: true
            });
            depthMat.depthTest = true;
            mesh.customDepthMaterial = depthMat;
            mesh.customDistanceMaterial = depthMat;
        } catch (e) {
            // ignore
        }

        this.mesh = mesh;
        return mesh;
    }

    addToScene(scene, y) {
        if (!this.mesh) {
            const mesh = this.createMesh(y);
            scene.add(mesh);
        } else {
            scene.add(this.mesh);
        }
    }

    update(delta) {
        try {
            if (!this.mesh || !this.mesh.material || !this.mesh.material.uniforms) return;
            const u = this.mesh.material.uniforms;
            if (u.time) u.time.value += delta;
            // sync light dir with sun if available
            if (this.app && this.app.scene && this.app.scene.getObjectByName) {
                // prefer app.sunLight if present
                if (this.app && this.app.scene && this.app.sunLight) {
                    if (u.lightDir && u.lightDir.value && typeof u.lightDir.value.copy === 'function') {
                        u.lightDir.value.copy(this.app.sunLight.position).normalize();
                    }
                }
            }
        } catch (e) { /* ignore */ }
    }

    dispose() {
        if (!this.mesh) return;
        if (this.mesh.geometry) this.mesh.geometry.dispose();
        if (this.mesh.material) this.mesh.material.dispose();
        if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
        this.mesh = null;
    }
}

export default MyWaterCeiling;
