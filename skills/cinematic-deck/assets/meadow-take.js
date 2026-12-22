/**
 * A long take through a vegetated world grown by ProcThreeTree: a wide shot of
 * a lone oak, a push under the crown with a gust at the midpoint, and the bark
 * at its closest frame. Supply the Three namespace, the threejs-tree-gen
 * namespace and the Sky class (three/addons/objects/Sky.js).
 *
 *   import * as THREE from 'three'
 *   import * as TreeGen from 'threejs-tree-gen'
 *   import { Sky } from 'three/addons/objects/Sky.js'
 *   const take = await createMeadowTake(THREE, TreeGen, Sky, renderer)
 *   take.render(t)          // t in [0, 1]; any t reproduces the same frame
 *   take.stats              // generation times and triangle counts
 */
export async function createMeadowTake(THREE, TreeGen, Sky, renderer, {
  duration = 22, oak = { species: 'English Oak', seed: 334, height: 13 },
  far = [
    ['Silver Birch', 11, -38, -62], ['Scots Pine', 7, 52, -88], ['Silver Birch', 19, 70, -40],
    ['Scots Pine', 3, -82, -105], ['English Oak', 902, 24, -120],
  ],
  barkDistance = 0.85, aspect = 16 / 9,
} = {}) {
  const { createTree, createGrassTile, generateGroundMaps, bakeImpostor, createTreeLOD } = TreeGen
  const stats = { gen: {} }
  const timed = (name, f) => { const t0 = performance.now(); const r = f(); stats.gen[name] = Math.round(performance.now() - t0); return r }
  const yieldFrame = () => new Promise((r) => setTimeout(r, 0))

  renderer.toneMapping = THREE.AgXToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(38, aspect, 0.05, 4000)

  // Sky and the same sky as image-based light.
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(81), THREE.MathUtils.degToRad(-128))
  const makeSky = (scale) => {
    const s = new Sky()
    s.scale.setScalar(scale)
    const u = s.material.uniforms
    u.turbidity.value = 6.5; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.86
    u.sunPosition.value.copy(sunDir)
    return s
  }
  scene.add(makeSky(3000))
  const envScene = new THREE.Scene()
  envScene.add(makeSky(1000))
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(envScene).texture
  scene.environmentIntensity = 0.55
  scene.fog = new THREE.FogExp2(0xc9cdc8, 0.0042)

  const sun = new THREE.DirectionalLight(0xffcf96, 3.6)
  sun.position.copy(sunDir).multiplyScalar(60)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 18, bottom: -6, near: 1, far: 140 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xbfd3ff, 0x5a4a2c, 0.45))

  // Terrain: flat in the camera corridor (positive z), hills behind the tree.
  const hn = (x, z) => Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) * 7 + Math.sin(x * 0.057 - z * 0.043) * 2.2
  const height = (x, z) => (hn(x, z) + 5) * THREE.MathUtils.smoothstep(Math.hypot(x, z), 30, 90) * THREE.MathUtils.smoothstep(-z, 0, 45) - 0.02
  timed('terrain', () => {
    const g = new THREE.PlaneGeometry(1600, 1600, 320, 320).rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)))
    g.computeVertexNormals()
    const maps = generateGroundMaps({ preset: 'meadow', size: 8 }, 512)
    for (const t of [maps.normal, maps.orm]) t.repeat.set(200, 200)
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
      normalMap: maps.normal, roughnessMap: maps.orm, color: 0x8d9a50, normalScale: new THREE.Vector2(0.8, 0.8),
    }))
    mesh.receiveShadow = true
    scene.add(mesh)
  })
  await yieldFrame()

  const hero = timed('hero', () => createTree({
    detail: 'closeup', resolution: 1024, barkResolution: 1024,
    ridges: 1.25, weathering: 0.66, scars: 0.4, lichen: 0.42, ...oak,
  }))
  hero.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  scene.add(hero)
  await yieldFrame()

  // Grass: dense tiles round the trunk, cheap ones across the wedge the wide shot sees.
  const grass = []
  const cam0 = new THREE.Vector2(-46, 38), L = cam0.length()
  const dense = timed('grass', () => createGrassTile({ preset: 'meadow', size: 8, seed: 21, height: 0.3 }, 512))
  const cheap = timed('grassCheap', () => createGrassTile({ preset: 'meadow', size: 8, seed: 22, height: 0.3, quality: 'mobile' }, 256))
  let denseUsed = false, cheapUsed = false
  for (let i = -8; i <= 3; i++) for (let j = -3; j <= 7; j++) {
    const c = new THREE.Vector2(i * 8, j * 8)
    const s = THREE.MathUtils.clamp(c.dot(cam0) / (L * L), 0, 1)
    const nearTrunk = Math.hypot(i, j) <= 3.3
    const inWedge = s < 0.78 && c.distanceTo(cam0.clone().multiplyScalar(s)) < 6 + 0.5 * (1 - s) * L
    if (!nearTrunk && !inWedge) continue
    let tile
    if (nearTrunk) { tile = denseUsed ? dense.clone() : dense; denseUsed = true }
    else { tile = cheapUsed ? cheap.clone() : cheap; cheapUsed = true }
    tile.position.set(i * 8, 0, j * 8)
    scene.add(tile)
    grass.push(tile)
  }
  await yieldFrame()

  const background = []
  timed('background', () => {
    for (const [species, seed, x, z] of far) {
      const tree = createTree({ species, seed, detail: 'balanced', resolution: 512 })
      const atlas = bakeImpostor(renderer, tree, { grid: 5, tile: 192 })
      const lod = createTreeLOD(tree, atlas, 70, { castShadow: false })
      lod.position.set(x, height(x, z), z)
      scene.add(lod)
      background.push({ tree, atlas, lod })
    }
  })

  // Closest frame: raycast from the camera side to the trunk axis, then stand back.
  const ray = new THREE.Raycaster()
  const from = new THREE.Vector3(-3.2, 1.45, 2.6)
  ray.set(from, new THREE.Vector3(0, 1.45, 0).sub(from).normalize())
  const hit = ray.intersectObject(hero, true)[0]
  const bark = hit
    ? { point: hit.point.clone(), normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld) }
    : { point: new THREE.Vector3(-0.5, 1.45, 0.4), normal: new THREE.Vector3(-0.78, 0, 0.62) }

  const keys = [
    { t: 0, eye: new THREE.Vector3(-46, 3.4, 38), at: new THREE.Vector3(0, 6.5, 0), fov: 30 },
    { t: 0.42, eye: new THREE.Vector3(-15, 2.4, 14), at: new THREE.Vector3(0, 7.5, 0), fov: 40 },
    { t: 0.72, eye: new THREE.Vector3(-4.8, 1.9, 4.6), at: new THREE.Vector3(0, 4.2, 0), fov: 46 },
    { t: 1, eye: bark.point.clone().addScaledVector(bark.normal, barkDistance).add(new THREE.Vector3(0, 0.06, 0)), at: bark.point.clone(), fov: 34 },
  ]
  const ease = (x) => x * x * (3 - 2 * x)
  const gust = (t) => 0.28 + 0.75 * Math.exp(-(((t - 0.5) / 0.1) ** 2))

  let triangles = 0
  hero.traverse((o) => { if (o.isMesh) triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 })
  stats.heroTriangles = triangles
  stats.grassTiles = grass.length

  function render(t) {
    let i = 0
    while (i < keys.length - 2 && t > keys[i + 1].t) i++
    const a = keys[i], b = keys[i + 1]
    const u = ease(THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1))
    camera.position.lerpVectors(a.eye, b.eye, u)
    camera.lookAt(new THREE.Vector3().lerpVectors(a.at, b.at, u))
    camera.fov = THREE.MathUtils.lerp(a.fov, b.fov, u)
    camera.updateProjectionMatrix()
    const seconds = t * duration, w = gust(t)
    hero.updateWind?.(seconds, w)
    for (const g of grass) g.updateWind?.(seconds, w)
    for (const f of background) f.tree.updateWind?.(seconds, w * 0.7)
    renderer.render(scene, camera)
    stats.calls = renderer.info.render.calls
    stats.triangles = renderer.info.render.triangles
  }

  function dispose() {
    for (const f of background) { scene.remove(f.lod); f.lod.levels[1].object.dispose(); f.tree.dispose(); f.atlas.dispose() }
    dense.dispose(); cheap.dispose(); hero.dispose?.(); pmrem.dispose()
  }

  return { scene, camera, render, dispose, stats, duration, bark }
}
