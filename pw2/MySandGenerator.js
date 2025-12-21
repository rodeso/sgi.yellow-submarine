import * as THREE from 'three';

/**
 * Procedural sand texture generation for the seafloor
 */
export class MySandGenerator {
    /**
     * Generates a diffuse color texture for sand
     */
    static generateSandTexture(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

    // Base sand color (user requested warm sand)
    // RGB: 164,146,74 -> #a4924a
    ctx.fillStyle = '#a4924a';
        ctx.fillRect(0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        for (let i = 0; i < width * height; i++) {
            const x = i % width;
            const y = Math.floor(i / width);

            // Add organic color variations using noise
            const noise = this._perlinLike(x * 0.03, y * 0.03, 1);
            const grain = (Math.random() - 0.5) * 15; // Tiny specks

            const idx = i * 4;
            // Slightly vary the RGB to look like real sand grains
            data[idx]     = Math.min(255, Math.max(0, 164 + noise * 20 + grain)); // R
            data[idx + 1] = Math.min(255, Math.max(0, 146 + noise * 15 + grain)); // G
            data[idx + 2] = Math.min(255, Math.max(0, 74  + noise * 10 + grain)); // B
        }

        ctx.putImageData(imageData, 0, 0);
        return new THREE.CanvasTexture(canvas);
    }

    /**
     * Generates a normal map for sand ripples
     */
    static generateSandNormal(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        for (let i = 0; i < width * height; i++) {
            const x = i % width;
            const y = Math.floor(i / width);

            // Create ripple patterns using sine waves + noise
            const ripple = Math.sin(x * 0.1 + y * 0.05) * 0.5;
            const noise = this._perlinLike(x * 0.1, y * 0.1, 5) * 0.3;
            
            // Calculate pseudo-normals (simplified)
            const nx = (ripple + noise) * 127 + 128;
            const ny = 128; // flat y-normal
            const nz = 255; // high z-up

            const idx = i * 4;
            data[idx]     = nx; 
            data[idx + 1] = ny;
            data[idx + 2] = nz;
            data[idx + 3] = 255;
        }

        ctx.putImageData(imageData, 0, 0);
        return new THREE.CanvasTexture(canvas);
    }

    /**
     * Generates a displacement map for terrain relief
     */
    static generateSandDisplacement(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Fill with neutral grey (0.5 = no displacement)
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        for (let i = 0; i < width * height; i++) {
            const x = i % width;
            const y = Math.floor(i / width);

            // Multi-frequency ripple patterns for subtle displacement
            // Uses two noise scales to create organic ripple effect
            const n1 = this._perlinLike(x * 0.02, y * 0.02, 10);  // Large ripples
            const n2 = this._perlinLike(x * 0.06, y * 0.06, 11);  // Medium ripples
            
            // Combine for gentle undulating surface
            const displacement = (n1 * 0.7 + n2 * 0.3) * 0.5;
            
            // Center around 0.5 (neutral), range ~0.3 to 0.7 for subtle effect
            const value = Math.floor((0.5 + displacement * 0.4) * 255);

            const idx = i * 4;
            data[idx] = value;      // R
            data[idx + 1] = value;  // G
            data[idx + 2] = value;  // B
            data[idx + 3] = 255;    // A
        }

        ctx.putImageData(imageData, 0, 0);
        return new THREE.CanvasTexture(canvas);
    }

    /**
     * Simple deterministic pseudo-random noise helper
     */
    static _perlinLike(x, y, seed = 1) {
        const i = Math.floor(x);
        const j = Math.floor(y);
        const fx = x - i;
        const fy = y - j;

        const a = this._hash(i, j, seed);
        const b = this._hash(i + 1, j, seed);
        const c = this._hash(i, j + 1, seed);
        const d = this._hash(i + 1, j + 1, seed);

        const ux = fx * fx * (3 - 2 * fx);
        const uy = fy * fy * (3 - 2 * fy);

        return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
    }

    static _hash(x, y, seed) {
        const val = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
        return (val - Math.floor(val)) * 2 - 1;
    }
}