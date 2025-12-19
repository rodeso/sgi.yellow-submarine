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
        return texture;
    }

    /**
     * Generate a crosshair texture
     * @param {number} width - texture width
     * @param {number} height - texture height
     * @returns {THREE.Texture}
     */
    static generateCrosshairTexture(width = 512, height = 512) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Clear with transparent background
        ctx.clearRect(0, 0, width, height);

        const centerX = width / 2;
        const centerY = height / 2;
        const crosshairColor = 'rgba(0, 255, 100, 0.8)'; // Greenish crosshair
        const lineWidth = 2;

        ctx.strokeStyle = crosshairColor;
        ctx.lineWidth = lineWidth;

        // Draw center circle
        ctx.beginPath();
        ctx.arc(centerX, centerY, 30, 0, Math.PI * 2);
        ctx.stroke();

        // Draw center dot
        ctx.fillStyle = crosshairColor;
        ctx.beginPath();
        ctx.arc(centerX, centerY, 3, 0, Math.PI * 2);
        ctx.fill();

        // Draw horizontal line
        ctx.beginPath();
        ctx.moveTo(centerX - 50, centerY);
        ctx.lineTo(centerX - 35, centerY);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(centerX + 35, centerY);
        ctx.lineTo(centerX + 50, centerY);
        ctx.stroke();

        // Draw vertical line
        ctx.beginPath();
        ctx.moveTo(centerX, centerY - 50);
        ctx.lineTo(centerX, centerY - 35);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(centerX, centerY + 35);
        ctx.lineTo(centerX, centerY + 50);
        ctx.stroke();

        // Draw corner markers
        const cornerDist = 80;
        const cornerSize = 15;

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
        return texture;
    }

}

export { PeriscopeTextures };
