import * as THREE from 'three';

/**
 * Simple text renderer for HUD using canvas-based texture
 */
class TextRenderer {
    
    constructor(width = 512, height = 128) {
        this.width = width;
        this.height = height;
        
        // Create canvas for text rendering
        this.canvas = document.createElement('canvas');
        this.canvas.width = width;
        this.canvas.height = height;
        this.ctx = this.canvas.getContext('2d');
        
        // Create texture from canvas
        this.texture = new THREE.CanvasTexture(this.canvas);
        this.texture.minFilter = THREE.LinearFilter;
        this.texture.magFilter = THREE.LinearFilter;
        
        // Text properties
        this.fontSize = 24;
        this.fontFamily = 'monospace';
        this.textColor = '#00FF00'; // Green terminal-style text
        this.backgroundColor = 'transparent';
    }
    
    /**
     * Update the text content
     * @param {string} text - Text to render
     */
    updateText(text) {
        const ctx = this.ctx;
        
        // Clear canvas
        ctx.clearRect(0, 0, this.width, this.height);
        
        // Set background if not transparent
        if (this.backgroundColor !== 'transparent') {
            ctx.fillStyle = this.backgroundColor;
            ctx.fillRect(0, 0, this.width, this.height);
        }
        
        // Set font
        ctx.font = `${this.fontSize}px ${this.fontFamily}`;
        ctx.fillStyle = this.textColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        
        // Add slight glow effect for better visibility
        ctx.shadowColor = this.textColor;
        ctx.shadowBlur = 8;
        
        // Split text into lines and render
        const lines = text.split('\n');
        const lineHeight = this.fontSize + 6;
        
        lines.forEach((line, i) => {
            ctx.fillText(line, 10, 10 + i * lineHeight);
        });
        
        // Update texture
        this.texture.needsUpdate = true;
    }
    
    /**
     * Format submarine coordinates for display
     * @param {THREE.Vector3} position - Submarine position
     * @param {THREE.Euler} rotation - Submarine rotation
     */
    formatCoordinates(position, rotation) {
        // Use submarine position as coordinates
        // Origin is at (0, 0, 0), standard Three.js coordinate system
        const x = position.x.toFixed(1);
        const y = position.y.toFixed(1);
        const z = position.z.toFixed(1);
        
        // Convert rotation to degrees
        const heading = ((rotation.y * 180 / Math.PI) % 360).toFixed(0);
        const pitch = ((rotation.x * 180 / Math.PI) % 360).toFixed(0);
        
        return `X: ${x}\nY: ${y}\nZ: ${z}\nAngle: ${heading}°`;
    }
    
    /**
     * Get the texture
     */
    getTexture() {
        return this.texture;
    }
    
    /**
     * Dispose resources
     */
    dispose() {
        this.texture.dispose();
    }
}

export { TextRenderer };
