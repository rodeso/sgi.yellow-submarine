# SGI 2025/2026 - PW2

## Group T01G06
| Name             | Number    | E-Mail             |
| ---------------- | --------- | ------------------ |
| Pedro Santos     | 202205900 | up202205900@up.pt  |
| Rodrigo de Sousa | 202205751 | up202205751@up.pt  |
| Rui Borges       | 202207475 | up202207475@up.pt  |

----
## Project information

- Scene
  - Aquarium inside an office setting.
  - Key elements: moving water surface, vent plume, corals/rocks/starfish scatter, roaming fish school, drifting marine snow, and the two TV helmets as focal points.
  - Submarine can be piloted around the rectangular tank while the flock steers away from it and obstacles.
  - Primary entry point: [index.html](index.html).

  - Strong points
  - Office-set aquarium diorama with moving water surface.
  - Rectangular tank footprint with procedural sand bed, scattered rocks, corals, starfish, and marine snow for depth.
  - Dense, instanced corals with LOD plus a fish flock that navigates around obstacles; BVH-accelerated raycasting and collisions.
  - Interactive props: retro TV helmets playing looping video and a controllable submarine; GUI toggles for LOD, helpers, and effects.
  - Post-processing pipeline with depth of field/periscope effects and text overlay pass.
  - Dynamic shadows from multiple light sources including the submarine's spotlight.
----
## Issues/Problems

- (items describing unimplemented features, bugs, problems, etc.)