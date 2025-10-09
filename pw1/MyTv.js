import * as THREE from 'three';

/**
 * Simple TV implemented as a compound Object3D.
 * Frame is made of boxes and screen is a plane.
 */
class MyTv extends THREE.Object3D {

    /**
     * @param {object} options width, height, frameThickness, depth, color, videoSrc
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        const width = options.width || 2.5;
        const height = options.height || 1.4;
        const frameThickness = options.frameThickness || 0.08;
        const depth = options.depth || 0.1;
        const color = options.color || 0x1a1a1a; // dark gray
        const floorTexture = options.floorTexture || null;
        const videoSrc = options.videoSrc || null;

        // TV frame material
        const frameMaterial = new THREE.MeshPhongMaterial({ 
            color: color,
            map: floorTexture,
            shininess: 30 
        });

        // TV back panel
        const backGeom = new THREE.BoxGeometry(width, height, depth);
        const backPanel = new THREE.Mesh(backGeom, frameMaterial);
        backPanel.position.set(0, 0, -depth/2);
        this.add(backPanel);

        // TV frame borders (top, bottom, left, right)
        const topFrameGeom = new THREE.BoxGeometry(width, frameThickness, frameThickness);
        const topFrame = new THREE.Mesh(topFrameGeom, frameMaterial);
        topFrame.position.set(0, height/2 - frameThickness/2, 0);
        this.add(topFrame);

        const bottomFrame = new THREE.Mesh(topFrameGeom, frameMaterial);
        bottomFrame.position.set(0, -height/2 + frameThickness/2, 0);
        this.add(bottomFrame);

        const sideFrameGeom = new THREE.BoxGeometry(frameThickness, height - 2*frameThickness, frameThickness);
        const leftFrame = new THREE.Mesh(sideFrameGeom, frameMaterial);
        leftFrame.position.set(-width/2 + frameThickness/2, 0, 0);
        this.add(leftFrame);

        const rightFrame = new THREE.Mesh(sideFrameGeom, frameMaterial);
        rightFrame.position.set(width/2 - frameThickness/2, 0, 0);
        this.add(rightFrame);

        // TV screen with video texture support
        this.video = null;
        this.videoTexture = null;
        
        if (videoSrc) {
            // Create video element
            this.video = document.createElement('video');
            this.video.src = videoSrc;
            this.video.loop = true;
            this.video.muted = false; // Keep audio on
            this.video.playsInline = true;
            this.video.autoplay = true;
            this.video.crossOrigin = 'anonymous';
            this.video.volume = 0.3; // Set volume to 30%
            
            // Add to DOM temporarily to ensure it loads (hidden)
            this.video.style.display = 'none';
            document.body.appendChild(this.video);
            
            // Wait for video to be ready
            this.video.addEventListener('loadeddata', () => {
                console.log('Video loaded successfully, duration:', this.video.duration);
                this.video.play().then(() => {
                    console.log('Video is playing');
                }).catch(err => {
                    console.log('Video autoplay failed:', err);
                });
            });
            
            this.video.addEventListener('error', (e) => {
                console.error('Video loading error:', e, this.video.error);
            });
            
            // Create video texture
            this.videoTexture = new THREE.VideoTexture(this.video);
            this.videoTexture.minFilter = THREE.LinearFilter;
            this.videoTexture.magFilter = THREE.LinearFilter;
            
            this.screenMaterial = new THREE.MeshBasicMaterial({ 
                map: this.videoTexture,
                side: THREE.FrontSide,
                toneMapped: false
            });
            
            // Add click listener to start video on user interaction
            const startVideo = () => {
                if (this.video.paused) {
                    this.video.play().then(() => {
                        console.log('Video started after user interaction');
                    }).catch(err => {
                        console.error('Failed to start video:', err);
                    });
                }
                document.removeEventListener('click', startVideo);
            };
            document.addEventListener('click', startVideo);
            
            // Try to play immediately
            this.video.play().catch(err => {
                console.log('Initial video autoplay blocked, waiting for user interaction');
            });
        } else {
            // Default black screen
            this.screenMaterial = new THREE.MeshPhongMaterial({ 
                color: 0x000000,
                emissive: 0x050505,
                shininess: 100 
            });
        }
        
        const screenGeom = new THREE.PlaneGeometry(width - 2*frameThickness, height - 2*frameThickness);
        this.screen = new THREE.Mesh(screenGeom, this.screenMaterial);
        this.screen.position.set(0, 0, -frameThickness/2 - 0.08);
        this.screen.rotation.y = Math.PI; // Rotate 180 degrees to face outward (toward viewer)
        this.add(this.screen);

        // Wall mount support arm
        const supportArmGeom = new THREE.BoxGeometry(0.3, 0.15, 0.4);
        const supportArm = new THREE.Mesh(supportArmGeom, frameMaterial);
        supportArm.position.set(0, 0, depth/2 + 0.2);
        this.add(supportArm);
        
        // Wall mount plate (
        const mountPlateGeom = new THREE.BoxGeometry(0.4, 0.4, 0.05);
        const mountPlate = new THREE.Mesh(mountPlateGeom, frameMaterial);
        mountPlate.position.set(0, 0, depth/2 + 0.4);
        this.add(mountPlate);
    }

    togglePower(isOn) {
        if (isOn) {
            if (this.videoTexture && this.video) {
                this.screenMaterial.map = this.videoTexture;
                this.screenMaterial.color.setHex(0xffffff); // Reset to white to show video
                this.video.play();
            }
        } else {
            this.screenMaterial.map = null;
            this.screenMaterial.color.setHex(0x000000); // Set to black
        
            this.video.pause();
        
        }
        
        // Update the material
        this.screenMaterial.needsUpdate = true;
    }
    
    /**
     * Update method to be called in the render loop
     * This ensures the video texture updates properly
     */
    update() {
        if (this.video && this.video.readyState >= this.video.HAVE_CURRENT_DATA) {
            // Ensure video is playing if it should be
            if (this.video.paused && this.video.readyState >= 2) {
                this.video.play().catch(() => {
                    // Silently fail if autoplay is still blocked
                });
            }
            
            // Mark texture as needing update
            if (this.videoTexture) {
                this.videoTexture.needsUpdate = true;
            }
        }
    }
}

MyTv.prototype.isGroup = true;

export { MyTv };
