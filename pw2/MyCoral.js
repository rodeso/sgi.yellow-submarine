// MyCoral.js
import * as THREE from 'three';
import { CoralShader } from './shaders/CoralShader.js';

export class MyCoral extends THREE.Group {
    /**
     * Accepts either:
     *   new MyCoral(5)
     * or
     *   new MyCoral({ size:0.5, complexity:6, color:0xff8866 })
     */
    constructor(opts = {}) {
        super();

        // normalize arguments
        if (typeof opts === 'number') {
            opts = { complexity: opts };
        }

        this._age = 0;

        const {
            size = 5.0,
            complexity = 5,
            color = 0xff8866
        } = opts;

        // optional texture passed via options
        if (opts.texture) this.userData.texture = opts.texture;

        // store public properties if needed later
        this.userData.size = size;
        this.userData.complexity = complexity;
        this.userData.color = color;

        // Generate and store palette for shader use (avoid undefined uniform)
        try {
            this.palette = this._generatePalette(color);
        } catch (e) {
            this.palette = [new THREE.Color(0xff8866), new THREE.Color(0xff8866), new THREE.Color(0xff8866), new THREE.Color(0xff8866), new THREE.Color(0xff8866)];
        }

        this.lod = new THREE.LOD();
        this.lod.addLevel(this.buildCoralMesh(complexity,size, color), 0);
        this.lod.addLevel(this.buildCoralMesh(Math.max(complexity-2, 2),size, color), 10);
        this.lod.addLevel(this.buildCylinderMesh(size, color), 15)
        this.add(this.lod);
    }

    // Helper: Create 5 shades based on input hex for the shader to mix
    _generatePalette(hexColor) {
        const base = new THREE.Color(hexColor);
        const hsl = {};
        base.getHSL(hsl);

        // Create variations: Highlights, Base, Shadows, Hue-shifts
        const c1 = new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(1.0, hsl.l + 0.2)); // Highlight
        const c2 = new THREE.Color().setHSL(hsl.h, hsl.s, hsl.l); // Base
        const c3 = new THREE.Color().setHSL((hsl.h + 0.05) % 1.0, hsl.s, hsl.l); // Hue Shift
        const c4 = new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0.0, hsl.l - 0.2)); // Darker
        const c5 = new THREE.Color().setHSL(hsl.h, hsl.s * 0.5, hsl.l * 0.5); // Desaturated Shadow

        return [c1, c2, c3, c4, c5];
    }

    _createShaderMaterial() {
        // Clone uniforms so each coral has independent properties if needed
        const uniforms = THREE.UniformsUtils.clone(CoralShader.uniforms);
        if (this.palette && Array.isArray(this.palette) && this.palette.length > 0) {
        uniforms.uColors.value = this.palette.map(c => new THREE.Vector3(c.r, c.g, c.b));}
    


        uniforms.uSeed.value = Math.random() * 100.0;
        uniforms.uScale.value = 4.0; // Control noise frequency

        // Assign texture if available
        if (this.userData && this.userData.texture) {
            uniforms.uMap.value = this.userData.texture;
        } else {
            // Provide a 1x1 white fallback texture to avoid sampling a null sampler
            const data = new Uint8Array([255, 255, 255, 255]);
            const whiteTex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
            whiteTex.needsUpdate = true;
            uniforms.uMap.value = whiteTex;
        }

        const material = new THREE.ShaderMaterial({
            uniforms: uniforms,
            vertexShader: CoralShader.vertexShader,
            fragmentShader: CoralShader.fragmentShader,
            side: THREE.DoubleSide,
            vertexColors: true // Important: allows geometry.attributes.color to tint the shader
        });

        // Store reference for updates (time)
        this._coralShaderUniforms = uniforms; 
        
        return material;
    }

    chooseNextRule(options) {
        const total = options.reduce((sum, o) => sum + o.prob, 0);
        let r = Math.random() * total;
        for (const o of options) {
            r -= o.prob;
            if (r <= 0) return o.rule;
        }
        return options[options.length - 1].rule;
    }

    buildCoralMesh(iterations, globalSize, hexColor) {

        // Parameters (tweakable)
        const baseAngle = 25 * THREE.MathUtils.DEG2RAD;
        const variableAngle = 12 * THREE.MathUtils.DEG2RAD;
        const lengthFactor = 0.80;
        const BASE_RADIUS = 0.4 * globalSize;
        const thicknessFactor = 0.6;
        const MIN_BRANCH_LENGTH = 0.035 * globalSize;

        // Rules (same style as before)
        const rules = {
            'X': 'F&[+X]F[-X]^X',
            'F': 'FF'
        };

        const stochasticRules = {
            'X': [
                { prob: 0.05, rule: 'F[-X]^X' },
                { prob: 0.15, rule: 'F[+X][-X]&X' },
                { prob: 0.05, rule: '+F[+X][&X]^X' },
                { prob: 0.15, rule: '[+X][-X]' },
                { prob: 0.20, rule: '[-X][+X]X' },
                { prob: 0.10, rule: '^X' },
                { prob: 0.10, rule: '&X' },
                { prob: 0.15, rule: '[+X]FX' },
                { prob: 0.025, rule: '&F' },
                { prob: 0.025, rule: '^F' }
            ],
            'F': [
                { prob: 0.95, rule: 'F' },
                { prob: 0.05, rule: 'FF' }
            ]
        };

        // Expand L-system
        let current = 'X';
        for (let it = 0; it < Math.max(1, iterations); it++) {
            let next = '';
            for (const ch of current) {
                if (stochasticRules[ch]) next += this.chooseNextRule(stochasticRules[ch]);
                else if (rules[ch]) next += rules[ch];
                else next += ch;
            }
            current = next;
        }

        // Turtle state
        const stack = [];
        let turtle = {
            position: new THREE.Vector3(0, 0, 0),
            quaternion: new THREE.Quaternion()
        };

        let branchLength = 0.15 * globalSize;
        let currentRadius = BASE_RADIUS * thicknessFactor;

        const axisX = new THREE.Vector3(1, 0, 0);
        const axisY = new THREE.Vector3(0, 1, 0);
        const axisZ = new THREE.Vector3(0, 0, 1);
        const q = new THREE.Quaternion();

        const randomAngle = (base) => base + (Math.random() * 2 - 1) * variableAngle;

        const branchMatrices = [];
        const leafCandidates = [];
        const leafMatrices = [];

        // Interpret the string
        for (let i = 0; i < current.length; i++) {
            const ch = current[i];

            switch (ch) {
                case 'F': {
                    // collapse runs of F
                    let run = 1;
                    while (i + run < current.length && current[i + run] === 'F') run++;

                    const startPos = turtle.position.clone();
                    const forward = new THREE.Vector3(0, 1, 0)
                        .applyQuaternion(turtle.quaternion)
                        .multiplyScalar(branchLength * run);
                    turtle.position.add(forward);

                    // prune leaf candidates that are at startPos
                    const EPS = 1e-4;
                    for (let k = leafCandidates.length - 1; k >= 0; k--) {
                        if (leafCandidates[k].position.distanceTo(startPos) <= EPS) {
                            leafCandidates.splice(k, 1);
                        }
                    }

                    const segLen = branchLength * run;
                    if (segLen >= MIN_BRANCH_LENGTH) {
                        const m = new THREE.Matrix4();
                        const orientation = new THREE.Quaternion().setFromUnitVectors(axisY, forward.clone().normalize());
                        const radius = currentRadius;
                        const scale = new THREE.Vector3(radius, segLen, radius);
                        m.compose(startPos, orientation, scale);
                        branchMatrices.push(m);
                    }

                    i += run - 1;
                    break;
                }

                case 'X': {
                    // not used
                    // treat as potential leaf/tip
                    // leafCandidates.push({
                    //     position: turtle.position.clone(),
                    //     quaternion: turtle.quaternion.clone()
                    // });
                    break;
                }

                case '+':
                    turtle.quaternion.multiply(q.setFromAxisAngle(axisZ, randomAngle(baseAngle)));
                    break;
                case '-':
                    turtle.quaternion.multiply(q.setFromAxisAngle(axisZ, -randomAngle(baseAngle)));
                    break;
                case '&':
                    turtle.quaternion.multiply(q.setFromAxisAngle(axisX, randomAngle(baseAngle)));
                    break;
                case '^':
                    turtle.quaternion.multiply(q.setFromAxisAngle(axisX, -randomAngle(baseAngle)));
                    break;
                case '[':
                    stack.push({
                        position: turtle.position.clone(),
                        quaternion: turtle.quaternion.clone(),
                        length: branchLength,
                        radius: currentRadius
                    });
                    branchLength *= lengthFactor;
                    currentRadius *= lengthFactor;
                    break;
                case ']': {
                    const state = stack.pop();
                    if (!state) break;
                    const EPS = 1e-5;
                    const samePos = state.position.distanceTo(turtle.position) <= EPS;
                    const quatDot = Math.abs(state.quaternion.dot(turtle.quaternion));
                    const sameQuat = quatDot >= 1 - 1e-6;
                    if (!samePos || !sameQuat) {
                        turtle.position = state.position;
                        turtle.quaternion = state.quaternion;
                    }
                    branchLength = state.length;
                    if (state.radius !== undefined) currentRadius = state.radius;
                    break;
                }
                default:
                    break;
            }
        }

        // Convert leaves
        for (const c of leafCandidates) {
            const lm = new THREE.Matrix4();
            lm.compose(c.position, c.quaternion, new THREE.Vector3(1, 1, 1).multiplyScalar(globalSize * 0.25));
            leafMatrices.push(lm);
        }

        // Build Group with instanced meshes
        const g = new THREE.Group();

    // Branch instanced mesh
    // create a branch cylinder with reduced tessellation for performance
    // lower radial/height segments significantly reduce triangle count per branch
    // (tuned for many-instance scenarios)
    const branchGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 6, 3);
        branchGeo.translate(0, 0.5, 0);
        // Adjust cap vertex normals so displacement pushes caps outward radially,
        // but blend with the original up-normal to avoid removing caps visually.
        try {
            branchGeo.computeVertexNormals();
            const posAttr = branchGeo.getAttribute('position');
            const normAttr = branchGeo.getAttribute('normal');
            if (posAttr && normAttr) {
                const p = posAttr.array;
                const n = normAttr.array;
                const cnt = posAttr.count;
                for (let i = 0; i < cnt; i++) {
                    const ix = i * 3;
                    const y = p[ix + 1];
                    // after translate, caps are near y==0 (bottom) or y==1 (top)
                    if (y <= 0.001 || y >= 0.999) {
                        // original normal
                        const oy = n[ix + 1];
                        // radial direction from center
                        let rx = p[ix + 0];
                        let rz = p[ix + 2];
                        const rlen = Math.hypot(rx, rz);
                        if (rlen > 1e-6) { rx /= rlen; rz /= rlen; } else { rx = 0; rz = 0; }
                        // blend factor: stronger radial at rim, weaker at cap center
                        const rimFactor = Math.min(1.0, Math.max(0.0, rlen / 0.06));
                        const blend = 0.5 * rimFactor; // 0..0.5
                        // blended normal = normalize( (1-blend)*up + blend*radial )
                        const upX = 0, upY = oy >= 0 ? 1 : -1, upZ = 0;
                        let bx = (1 - blend) * upX + blend * rx;
                        let by = (1 - blend) * upY + blend * 0;
                        let bz = (1 - blend) * upZ + blend * rz;
                        const blen = Math.hypot(bx, by, bz) || 1.0;
                        bx /= blen; by /= blen; bz /= blen;
                        n[ix + 0] = bx; n[ix + 1] = by; n[ix + 2] = bz;
                    }
                }
                normAttr.needsUpdate = true;
            }
        } catch (e) {}

        // Add vertex colors to geometry
        const colorObj = new THREE.Color(hexColor);
        const count = branchGeo.attributes.position.count;
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            colors[i * 3] = colorObj.r;
            colors[i * 3 + 1] = colorObj.g;
            colors[i * 3 + 2] = colorObj.b;
        }
        branchGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        // Create Shader Material
        const branchMat = this._createShaderMaterial();

        const branchInst = new THREE.InstancedMesh(branchGeo, branchMat, Math.max(1, branchMatrices.length));
        branchInst.name = 'branches';
        for (let i = 0; i < branchMatrices.length; i++) {
            branchInst.setMatrixAt(i, branchMatrices[i]);
        }
        branchInst.instanceMatrix.needsUpdate = true;
        g.add(branchInst);

        // Leaves instanced mesh (if any)
        if (leafMatrices.length > 0) {
            const leafGeo = new THREE.IcosahedronGeometry(0.2 * globalSize, 0);
                const leafMat = new THREE.MeshStandardMaterial({
                    color: hexColor,
                    metalness: 0,
                    roughness: 0.8
                });
                if (this.userData && this.userData.texture) {
                    try { leafMat.map = this.userData.texture; leafMat.needsUpdate = true; } catch (e) {}
                }
            const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, leafMatrices.length);
            leafInst.name = 'leaves';
            for (let i = 0; i < leafMatrices.length; i++) {
                leafInst.setMatrixAt(i, leafMatrices[i]);
            }
            leafInst.instanceMatrix.needsUpdate = true;
            g.add(leafInst);
        }

        // final adjustments to match previous placement expectations
        g.scale.setScalar(0.4 * globalSize);
        g.position.y = 0;

        return g;
    }

    buildCylinderMesh(globalSize, hexColor) {
        // Create a simple cylinder to represent distant coral
        const group = new THREE.Group();
        
        const height = 0.6 * globalSize;
        const radius = 0.1 * globalSize;
        
    // reduced tessellation cylinder for distant LOD to lower triangle count
    // lower segments to reduce triangles for many distant corals
    const cylinderGeo = new THREE.CylinderGeometry(radius, radius * 0.8, height, 6, 1);
        cylinderGeo.translate(0, height / 2, 0); // Position base at origin
        // Adjust cap normals for cylinder LOD so displacement affects rims correctly
        try {
            cylinderGeo.computeVertexNormals();
            const posAttrC = cylinderGeo.getAttribute('position');
            const normAttrC = cylinderGeo.getAttribute('normal');
            if (posAttrC && normAttrC) {
                const p = posAttrC.array;
                const n = normAttrC.array;
                const cnt = posAttrC.count;
                for (let i = 0; i < cnt; i++) {
                    const ix = i * 3;
                    const y = p[ix + 1];
                    // cylinder translated so base at y==0 and top at y==height
                    if (y <= 0.001 || y >= (height - 0.001)) {
                        // preserve original normal Y sign so we can fallback to a sensible up/down
                        const origNy = n[ix + 1];
                        let nx = p[ix + 0];
                        let nz = p[ix + 2];
                        const len = Math.hypot(nx, nz);
                        if (len > 1e-6) {
                            nx /= len; nz /= len;
                            // set radial normal (caps should point outward at rim)
                            n[ix + 0] = nx; n[ix + 1] = 0; n[ix + 2] = nz;
                        } else {
                            // degenerate: vertex sits on center of cap. Use up/down normal
                            n[ix + 0] = 0; n[ix + 1] = (origNy >= 0 ? 1 : -1); n[ix + 2] = 0;
                        }
                    }
                }
                // Ensure all normals are unit-length and valid (no zeros/NaNs)
                for (let j = 0; j < cnt; j++) {
                    const ix = j * 3;
                    let nx = n[ix + 0];
                    let ny = n[ix + 1];
                    let nz = n[ix + 2];
                    if (!isFinite(nx) || !isFinite(ny) || !isFinite(nz)) {
                        // fallback to up-normal
                        nx = 0; ny = 1; nz = 0;
                    }
                    const len = Math.hypot(nx, ny, nz);
                    if (len > 1e-6) {
                        n[ix + 0] = nx / len;
                        n[ix + 1] = ny / len;
                        n[ix + 2] = nz / len;
                    } else {
                        // degenerate: set to up/down depending on original Y sign
                        n[ix + 0] = 0; n[ix + 1] = 1; n[ix + 2] = 0;
                    }
                }
                normAttrC.needsUpdate = true;
            }
        } catch (e) {}
        
        // Initialize shared material if needed
        if (!MyCoral._sharedCylinderMat) {
            MyCoral._sharedCylinderMat = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                metalness: 0.1,
                roughness: 0.8,
                side: THREE.DoubleSide,
                vertexColors: true
            });
        }
        
        const cylinderMat = MyCoral._sharedCylinderMat;

        if (this.userData && this.userData.texture) {
            try {
                if (cylinderMat.map !== this.userData.texture) {
                    cylinderMat.map = this.userData.texture;
                    cylinderMat.displacementMap = this.userData.texture;
                    cylinderMat.displacementScale = 0.06;
                    cylinderMat.needsUpdate = true;
                }
            } catch (e) {}
        }

        // Add vertex colors
        const colorObj = new THREE.Color(hexColor);
        const count = cylinderGeo.attributes.position.count;
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            colors[i * 3] = colorObj.r;
            colors[i * 3 + 1] = colorObj.g;
            colors[i * 3 + 2] = colorObj.b;
        }
        cylinderGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        
        const cylinderMesh = new THREE.Mesh(cylinderGeo, cylinderMat);
        group.add(cylinderMesh);
        
        // Match the scaling applied to the full coral mesh
        group.scale.setScalar(0.4 * globalSize);
        group.position.y = 0;
        
        return group;
    }

    // Optional helpers
    getStatistics() {
        const branches = this.children.find(c => c.name === 'branches');
        const leaves = this.children.find(c => c.name === 'leaves');
        let s = '';
        if (branches) s += `Branches: ${branches.count ?? 0}\n`;
        if (leaves) s += `Leaves: ${leaves.count ?? 0}\n`;
        return s;
    }

    applyShading(style) {
        const wire = style === 'wireframe';
        this.traverse(obj => {
            if (obj.isMesh && obj.material && 'wireframe' in obj.material) {
                obj.material.wireframe = wire;
            }
        });
    }

    editCoral(angle, axis = new THREE.Vector3(0, 0, 1)) {
        if (typeof angle !== 'number') return;

        // Ensure coral pivots around its base: this group's origin should be at base.       
        // // Set local rotation (overwrites per-frame lever angle).
        // Use axis-aligned rotation mapped to Euler if axis is canonical Z (common case).
        const ax = axis.clone().normalize();
        // For common case (Z axis), set rotation.z directly for simplicity & performance
        if (ax.x === 0 && ax.y === 0 && Math.abs(ax.z - 1) < 1e-6) {
            this.rotation.z = angle;
        } else {
            // generic axis: build quaternion and apply to group
            const q = new THREE.Quaternion().setFromAxisAngle(ax, angle);
            this.quaternion.copy(q);
        }
    }

    dispose() {
        this.traverse(obj => {
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
                else obj.material.dispose();
            }
        });
    }

    update(delta) {
        if (!this.app || !this.app.timePaused) {
            this._age += delta;

            const baseX = this.position.x;
            const baseZ = this.position.z;

            const swayAngle = Math.sin(this._age * 0.5) * 0.05; // radians
            this.editCoral(swayAngle); // slow rotation

            if (this.app && this.app.camera && this.lod) {
                this.lod.update(this.app.camera);
                const visible = this.lod.children.find(c => c.visible);
                if (visible) {
                    this.mesh = visible;
                    this.lod.children.forEach(c => c.userData._active = (c === visible));
                }
            }
        }
        // update shader time uniform if present
        if (this._coralShaderUniforms && this._coralShaderUniforms.uTime) {
            this._coralShaderUniforms.uTime.value += delta || 0.016;
        }
    }
}

export default MyCoral;
