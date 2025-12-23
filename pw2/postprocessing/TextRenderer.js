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
        
        // Load spritesheet
        this.spritesheet = new Image();
        this.spritesheet.src = 'textures/spritesheet.png';
        this.spritesheetLoaded = false;
        this.spritesheet.onload = () => {
            this.spritesheetLoaded = true;
            if (this._lastText) {
                this.updateText(this._lastText);
            }
        };

        this._lastText = null;
        this._renderedText = null;
        this.cols = 15;
    }
    
    getCharPosition(char) {
        const code = char.charCodeAt(0);
        
        // Numbers 0-9
        if (code >= 48 && code <= 57) {
            const offset = code - 48;
            // Start Row 2, Col 2 (1-based) -> Row 1, Col 1 (0-based)
            return { row: 1, col: 1 + offset };
        }
        
        // Colon :
        if (char === ':') {
            // Row 1, Col 13 (1-based) -> Row 0, Col 12 (0-based)
            // Assumed based on proximity to - (14) and . (15)
            return { row: 1, col: 11 };
        }
        
        // Letters A-Z
        const upper = char.toUpperCase();
        const upperCode = upper.charCodeAt(0);
        if (upperCode >= 65 && upperCode <= 90) {
            const offset = upperCode - 65;
            // Start Row 3, Col 4 (1-based) -> Row 2, Col 3 (0-based)
            const startLinear = 2 * 15 + 3;
            const currentLinear = startLinear + offset;
            return {
                row: Math.floor(currentLinear / 15),
                col: currentLinear % 15
            };
        }
        
        // Dot .
        if (char === '.') {
             // Row 1, Col 15 (1-based) -> Row 0, Col 14 (0-based)
             return { row: 0, col: 14 };
        }
        
        // Minus -
        if (char === '-') {
            // Row 1, Col 14 (1-based) -> Row 0, Col 13 (0-based)
            return { row: 0, col: 13 };
        }

        // Space
        if (char === ' ') {
            return null; 
        }
        
        return null; 
    }

    /**
     * Update the text content
     * @param {string} text - Text to render
     */
    updateText(text) {
        this._lastText = text;
        if (!this.spritesheetLoaded) return;

        // Only update if text has changed
        if (this._renderedText === text) return;
        this._renderedText = text;

        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.width, this.height);
        
        const cellWidth = this.spritesheet.width / this.cols;
        const cellHeight = cellWidth; 
        
        const charSize = 24; 
        // Increase spacing to avoid overlapping if characters are wide
        const spacing = 14;
        const lineHeight = 24;
        
        let cursorX = 10;
        let cursorY = 10;
        
        for (const char of text) {
            if (char === '\n') {
                cursorX = 10;
                cursorY += lineHeight;
                continue;
            }
            
            // Handle space separately to reduce gap width
            if (char === ' ') {
                cursorX += spacing * 0.5;
                continue;
            }
            
            const pos = this.getCharPosition(char);
            if (pos) {
                const sx = pos.col * cellWidth;
                const sy = pos.row * cellHeight;
                
                // Fix bleeding and alignment
                // Shift window right to capture the character correctly
                const cropLeft = 10;
                const cropRight = -10;
                const cropTop = 5;
                const cropBottom = 5;
                
                const srcX = sx + cropLeft;
                const srcY = sy + cropTop;
                const srcW = cellWidth - (cropLeft + cropRight);
                const srcH = cellHeight - (cropTop + cropBottom);
                
                // Maintain aspect ratio
                const dstH = charSize;
                // Fix stretched appearance by compressing width
                const dstW = (srcW / srcH) * dstH * 0.8;
                
                ctx.drawImage(
                    this.spritesheet,
                    srcX, srcY, 
                    srcW, srcH,
                    cursorX, cursorY, dstW, dstH
                );
            }
            
            cursorX += spacing;
        }
        
        this.texture.needsUpdate = true;
    }

    /**
     * Format submarine coordinates for display
     * @param {THREE.Vector3} position - Submarine position
     * @param {THREE.Euler} rotation - Submarine rotation
     */
    formatCoordinates(position, rotation) {
        const x = position.x.toFixed(1);
        const y = position.y.toFixed(1);
        const z = position.z.toFixed(1);
        const heading = ((rotation.y * 180 / Math.PI) % 360).toFixed(0);
        return `X: ${x}\nY: ${y}\nZ: ${z}\nAngle: ${heading}`;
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
