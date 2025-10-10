import * as THREE from 'three';

class MyHelicopter extends THREE.Group {
  /**
   * @param {number} scaleFactor - Multiplier for the size of the helicopter
   */
  constructor(scaleFactor = 1) {
    super();

    // Body
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0xff5500 });
    const bodyGeometry = new THREE.SphereGeometry(0.4 * scaleFactor, 16, 16);
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.scale.set(2, 1, 1); // stretch along X-axis
    this.add(body);

    // Tail boom
    const tailMaterial = new THREE.MeshStandardMaterial({ color: 0xff5500 });
    const tailGeometry = new THREE.BoxGeometry(1 * scaleFactor, 0.1 * scaleFactor, 0.1 * scaleFactor); // shorter tail
    const tail = new THREE.Mesh(tailGeometry, tailMaterial);
    tail.position.x = -1.25 * scaleFactor;
    this.add(tail);

    // Main rotor
    const mainRotorGeometry = new THREE.BoxGeometry(0.1 * scaleFactor, 5 * scaleFactor, 0.1 * scaleFactor);
    const mainRotorMaterial = new THREE.MeshStandardMaterial({ color: 0x333333, specular: 0xffffff, shininess: 10 });
    this.mainRotor = new THREE.Mesh(mainRotorGeometry, mainRotorMaterial);
    this.mainRotor.position.set(0, 0.35 * scaleFactor, 0);
    this.mainRotor.rotation.x = Math.PI / 2;
    this.add(this.mainRotor);

    // Tail rotor
    const tailRotorGeometry = new THREE.BoxGeometry(0.05 * scaleFactor, 0.5 * scaleFactor, 0.05 * scaleFactor);
    const tailRotorMaterial = new THREE.MeshStandardMaterial({ color: 0x333333, specular: 0xffffff, shininess: 10 });
    this.tailRotor = new THREE.Mesh(tailRotorGeometry, tailRotorMaterial);
    this.tailRotor.position.set(-1.75 * scaleFactor, 0, 0);
    this.tailRotor.rotation.z = Math.PI / 2;
    this.add(this.tailRotor);

    // Landing skids
    const skidMaterial = new THREE.MeshStandardMaterial({ color: 0x333333, specular: 0xffffff, shininess: 10 });
    const skid1 = new THREE.Mesh(new THREE.BoxGeometry(1.5 * scaleFactor, 0.05 * scaleFactor, 0.05 * scaleFactor), skidMaterial);
    skid1.position.set(0, -0.35 * scaleFactor, 0.25 * scaleFactor);
    this.add(skid1);

    const skid2 = new THREE.Mesh(new THREE.BoxGeometry(1.5 * scaleFactor, 0.05 * scaleFactor, 0.05 * scaleFactor), skidMaterial);
    skid2.position.set(0, -0.35 * scaleFactor, -0.25 * scaleFactor);
    this.add(skid2);

    // Hover animation
    this.clock = new THREE.Clock();
    this.scaleFactor = scaleFactor; // store for reference
  }

  update() {
    const delta = this.clock.getElapsedTime();

    // Spin rotors
    this.mainRotor.rotation.z += 0.3;
    this.tailRotor.rotation.z += 0.5;

    // Hover up and down
    this.position.y = 6 * this.scaleFactor + Math.sin(delta * 2) * 0.2 * this.scaleFactor;
  }
}


export { MyHelicopter };