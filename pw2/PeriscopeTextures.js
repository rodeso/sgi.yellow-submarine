import * as THREE from 'three';

/**
 * Utility class to generate procedural textures for the periscope HUD
 */
class PeriscopeTextures {

    /**
     * Generate a lens scratches/dirt texture
     * @param {number} width - texture width
     * @param {number} height - texture height
     * @returns {THREE.Texture}
     */
    static generateScratchesTexture(width = 512, height = 512) {
        // Cache by size so repeated calls reuse the same GPU texture
        const key = `scratches_${width}x${height}`;
        if (!PeriscopeTextures._cache) PeriscopeTextures._cache = new Map();
        if (PeriscopeTextures._cache.has(key)) return PeriscopeTextures._cache.get(key);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Clear with transparent background
        ctx.clearRect(0, 0, width, height);

        // Add some random scratches - made more obvious
        ctx.lineWidth = 1.5;

        // Long scratches
        for (let i = 0; i < 40; i++) {
            ctx.beginPath();
            const x1 = Math.random() * width;
            const y1 = Math.random() * height;
            const length = Math.random() * 150 + 50;
            const angle = Math.random() * Math.PI * 2;
            const x2 = x1 + Math.cos(angle) * length;
            const y2 = y1 + Math.sin(angle) * length;
            
            const alpha = Math.random() * 0.4 + 0.3;
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
        }

        // Short scratches
        ctx.lineWidth = 1;
        for (let i = 0; i < 30; i++) {
            ctx.beginPath();
            const x1 = Math.random() * width;
            const y1 = Math.random() * height;
            const length = Math.random() * 40 + 10;
            const angle = Math.random() * Math.PI * 2;
            const x2 = x1 + Math.cos(angle) * length;
            const y2 = y1 + Math.sin(angle) * length;
            
            const alpha = Math.random() * 0.5 + 0.3;
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
        }

        // Add some dirt spots
        for (let i = 0; i < 80; i++) {
            const x = Math.random() * width;
            const y = Math.random() * height;
            const radius = Math.random() * 4 + 1;
            const alpha = Math.random() * 0.3 + 0.2;
            
            ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
        }

        // Add some larger smudges
        for (let i = 0; i < 15; i++) {
            const x = Math.random() * width;
            const y = Math.random() * height;
            const radius = Math.random() * 30 + 15;
            const alpha = Math.random() * 0.25 + 0.1;
            
            const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
            gradient.addColorStop(0, `rgba(50, 50, 50, ${alpha})`);
            gradient.addColorStop(1, 'rgba(50, 50, 50, 0)');
            
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        PeriscopeTextures._cache.set(key, texture);
        return texture;
    }

    /**
     * Generate a measurement scale/reticle texture
     * @param {number} width - texture width
     * @param {number} height - texture height
     * @returns {THREE.Texture}
     */
    static generateCrosshairTexture(width = 512, height = 512) {
        const key = `crosshair_${width}x${height}`;
        if (!PeriscopeTextures._cache) PeriscopeTextures._cache = new Map();
        if (PeriscopeTextures._cache.has(key)) return PeriscopeTextures._cache.get(key);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Clear with transparent background
        ctx.clearRect(0, 0, width, height);

        const centerX = width / 2;
        const centerY = height / 2;
        const scaleColor = 'rgba(0, 255, 100, 0.8)'; // Greenish scale
        const lineWidth = 2;

        ctx.strokeStyle = scaleColor;
        ctx.fillStyle = scaleColor;
        ctx.lineWidth = lineWidth;
        ctx.font = '12px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Draw center dot
        ctx.beginPath();
        ctx.arc(centerX, centerY, 3, 0, Math.PI * 2);
        ctx.fill();

        // Vertical scale (elevation/depth)
        const vScaleLength = 180;
        const vScaleStart = centerY - vScaleLength;
        const vScaleEnd = centerY + vScaleLength;
        
        // Main vertical line
        ctx.beginPath();
        ctx.moveTo(centerX, vScaleStart);
        ctx.lineTo(centerX, vScaleEnd);
        ctx.stroke();

        // Vertical tick marks and labels (every 10 units)
        const vTickSpacing = 30; // pixels between ticks
        const numVTicks = Math.floor(vScaleLength / vTickSpacing);
        
        for (let i = -numVTicks; i <= numVTicks; i++) {
            const y = centerY + i * vTickSpacing;
            const tickLength = (i === 0) ? 15 : (i % 2 === 0) ? 12 : 8;
            
            // Draw tick mark
            ctx.beginPath();
            ctx.moveTo(centerX - tickLength, y);
            ctx.lineTo(centerX + tickLength, y);
            ctx.stroke();
            
            // Draw label for major ticks (every other tick)
            if (i % 2 === 0 && i !== 0) {
                const label = Math.abs(i * 5).toString();
                ctx.fillText(label, centerX + 25, y);
            }
        }

        // Horizontal scale (azimuth/bearing)
        const hScaleLength = 180;
        const hScaleStart = centerX - hScaleLength;
        const hScaleEnd = centerX + hScaleLength;
        
        // Main horizontal line
        ctx.beginPath();
        ctx.moveTo(hScaleStart, centerY);
        ctx.lineTo(hScaleEnd, centerY);
        ctx.stroke();

        // Horizontal tick marks and labels (every 10 units)
        const hTickSpacing = 30; // pixels between ticks
        const numHTicks = Math.floor(hScaleLength / hTickSpacing);
        
        for (let i = -numHTicks; i <= numHTicks; i++) {
            const x = centerX + i * hTickSpacing;
            const tickLength = (i === 0) ? 15 : (i % 2 === 0) ? 12 : 8;
            
            // Draw tick mark
            ctx.beginPath();
            ctx.moveTo(x, centerY - tickLength);
            ctx.lineTo(x, centerY + tickLength);
            ctx.stroke();
            
            // Draw label for major ticks (every other tick)
            if (i % 2 === 0 && i !== 0) {
                const label = Math.abs(i * 5).toString();
                ctx.fillText(label, x, centerY - 25);
            }
        }

        // Draw corner frame markers for reference
        const cornerDist = 220;
        const cornerSize = 20;
        ctx.lineWidth = 2;

        // Top-left
        ctx.beginPath();
        ctx.moveTo(centerX - cornerDist, centerY - cornerDist + cornerSize);
        ctx.lineTo(centerX - cornerDist, centerY - cornerDist);
        ctx.lineTo(centerX - cornerDist + cornerSize, centerY - cornerDist);
        ctx.stroke();

        // Top-right
        ctx.beginPath();
        ctx.moveTo(centerX + cornerDist - cornerSize, centerY - cornerDist);
        ctx.lineTo(centerX + cornerDist, centerY - cornerDist);
        ctx.lineTo(centerX + cornerDist, centerY - cornerDist + cornerSize);
        ctx.stroke();

        // Bottom-left
        ctx.beginPath();
        ctx.moveTo(centerX - cornerDist, centerY + cornerDist - cornerSize);
        ctx.lineTo(centerX - cornerDist, centerY + cornerDist);
        ctx.lineTo(centerX - cornerDist + cornerSize, centerY + cornerDist);
        ctx.stroke();

        // Bottom-right
        ctx.beginPath();
        ctx.moveTo(centerX + cornerDist - cornerSize, centerY + cornerDist);
        ctx.lineTo(centerX + cornerDist, centerY + cornerDist);
        ctx.lineTo(centerX + cornerDist, centerY + cornerDist - cornerSize);
        ctx.stroke();

        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        PeriscopeTextures._cache.set(key, texture);
        return texture;
    }

}

export { PeriscopeTextures };
