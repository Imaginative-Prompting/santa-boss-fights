// @module key=envlight order=90
// The sky bakes its reflection maps in init(). Right after that, and before all shaders are compiled, the lights put them into the scene.
export default function create(G) {
  return { init() { G.lights?.applyEnvironment?.(0); } };
}
