import * as THREE from 'three';

/**
 * Simple Picture Frame made of 4 Rectangular Prisms, with optional picture texture
 */
class MyPictureFrame extends THREE.Object3D {
  constructor({
    width = 2,
    height = 2,
    frameWidth = 0.1,
    frameThickness = 0.1,
    frameDepth = 0.2,
    color = 0x8B4513,
    texturePath = null
  } = {}) {
    super();

    // Horizontal bars (top & bottom)
    const horizontalGeometry = new THREE.BoxGeometry(width, frameWidth, frameDepth);
    const material = new THREE.MeshStandardMaterial({ color });

    const topBar = new THREE.Mesh(horizontalGeometry, material);
    topBar.position.set(0, height / 2 - frameWidth / 2, 0);

    const bottomBar = new THREE.Mesh(horizontalGeometry, material);
    bottomBar.position.set(0, -height / 2 + frameWidth / 2, 0);

    // Vertical bars (left & right)
    const verticalGeometry = new THREE.BoxGeometry(frameWidth, height - 2 * frameWidth, frameDepth);

    const leftBar = new THREE.Mesh(verticalGeometry, material);
    leftBar.position.set(-width / 2 + frameWidth / 2, 0, 0);

    const rightBar = new THREE.Mesh(verticalGeometry, material);
    rightBar.position.set(width / 2 - frameWidth / 2, 0, 0);

    // Add bars to the frame
    this.add(topBar);
    this.add(bottomBar);
    this.add(leftBar);
    this.add(rightBar);

    // Add picture (plane with texture) if texturePath is provided
    if (texturePath) {
      const loader = new THREE.TextureLoader();
      const pictureTexture = loader.load(texturePath);
      const pictureMaterial = new THREE.MeshBasicMaterial({ map: pictureTexture });
      const pictureGeometry = new THREE.PlaneGeometry(width - frameWidth * 2, height - frameWidth * 2);
      const pictureMesh = new THREE.Mesh(pictureGeometry, pictureMaterial);
      pictureMesh.position.set(0, 0, frameDepth / 2-0.05); // Slightly in the frame
      this.add(pictureMesh);
    }
  }
}


export { MyPictureFrame};