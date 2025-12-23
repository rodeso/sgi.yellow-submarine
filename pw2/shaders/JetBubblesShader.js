export const vertexShader = `
  attribute vec3 aInitPos;
  attribute vec3 aVel;
  attribute float aStart;
  attribute float aLife;
  attribute float aSize;
  uniform float uTime;
  uniform vec3 uGravity;
  uniform float uPixelRatio;
  uniform float uSizeMul;
  varying float vLifeT;
  void main() {
    float t = uTime - aStart;
    if (t < 0.0 || t > aLife) {
      // move off-screen
      vLifeT = -1.0;
      gl_Position = vec4(0.0, -9999.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    vec3 pos = aInitPos + aVel * t + 0.5 * uGravity * t * t;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float lifeT = clamp(t / aLife, 0.0, 1.0);
    vLifeT = lifeT;
    // perspective-correct point size
    gl_PointSize = aSize * uSizeMul * (uPixelRatio / -mvPos.z);
  }
`;

export const fragmentShader = `
  precision mediump float;
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uAlphaMul;
  varying float vLifeT;
  void main() {
    if (vLifeT < 0.0) discard;
    vec4 c = texture2D(uMap, gl_PointCoord);
    // fade out over lifetime
    float alpha = c.a * (1.0 - vLifeT) * uAlphaMul;
    alpha = clamp(alpha, 0.0, 1.0);
    gl_FragColor = vec4(uColor * c.rgb, alpha);
    if (gl_FragColor.a < 0.01) discard;
  }
`;
