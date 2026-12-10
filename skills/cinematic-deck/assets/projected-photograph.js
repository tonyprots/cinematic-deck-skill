/**
 * Paint a locked perspective plate onto a static set. The live view and actors
 * use the normal Three.js camera and depth buffer. Supply the Three namespace.
 */
function createProjectedPhotograph(THREE, renderer, {
  camera, image, proxies, maxViewAngle = 35, featherAngle = 6,
  depthBias = 0.015, maxDepthSize = 2048
}) {
  const width = image?.naturalWidth || image?.width,
    height = image?.naturalHeight || image?.height
  if (!camera?.isPerspectiveCamera || !width || !height) {
    throw new TypeError('Supply a perspective source camera and a decoded sRGB image or canvas.')
  }
  if (Math.abs(width - camera.aspect * height) > 1) {
    throw new RangeError('Match the source camera aspect to the registered plate.')
  }
  if (!(maxViewAngle > featherAngle && maxViewAngle <= 90 && featherAngle > 0) ||
      !Number.isFinite(depthBias) || depthBias < 0 || !Number.isInteger(maxDepthSize) || maxDepthSize < 1) {
    throw new RangeError('Check the view angles, depth bias and depth-map size.')
  }
  if (renderer.capabilities.logarithmicDepthBuffer || renderer.capabilities.reversedDepthBuffer) {
    throw new Error('Use conventional WebGL perspective depth for the source capture.')
  }
  if (!Array.isArray(proxies) || !proxies.length || proxies.some(mesh =>
    !mesh?.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh || mesh.isBatchedMesh ||
    mesh.geometry.morphAttributes.position?.length)) {
    throw new TypeError('Supply the static, opaque mesh proxies as an array.')
  }

  camera.updateWorldMatrix(true, false)
  camera.updateProjectionMatrix()
  const source = camera.clone(false)
  source.matrixAutoUpdate = false
  source.matrix.copy(camera.matrixWorld)
  source.updateMatrixWorld(true)

  const scale = Math.min(1, maxDepthSize / Math.max(width, height),
    renderer.capabilities.maxTextureSize / Math.max(width, height)),
    depthWidth = Math.max(1, Math.round(width * scale)),
    depthHeight = Math.max(1, Math.round(height * scale)),
    depth = new THREE.DepthTexture(depthWidth, depthHeight, THREE.UnsignedIntType),
    target = new THREE.WebGLRenderTarget(depthWidth, depthHeight, { depthTexture: depth }),
    blockers = new THREE.Scene(),
    opaque = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false })
  for (const mesh of proxies) {
    mesh.updateWorldMatrix(true, false)
    const blocker = new THREE.Mesh(mesh.geometry, opaque)
    blocker.matrixAutoUpdate = false
    blocker.matrix.copy(mesh.matrixWorld)
    blockers.add(blocker)
  }
  const previous = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(),
    mip = renderer.getActiveMipmapLevel(), xr = renderer.xr.enabled
  try {
    renderer.xr.enabled = false
    renderer.setRenderTarget(target)
    renderer.clear(false, true, false)
    renderer.render(blockers, source)
  } catch (error) {
    target.dispose()
    throw error
  } finally {
    renderer.setRenderTarget(previous, face, mip)
    renderer.xr.enabled = xr
    opaque.dispose()
  }

  const texture = new THREE.Texture(image)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.premultiplyAlpha = false
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  texture.needsUpdate = true
  const radians = Math.PI / 180, materials = new Set(),
    uniforms = {
      ppMatrix: { value: new THREE.Matrix4().multiplyMatrices(source.projectionMatrix, source.matrixWorldInverse) },
      ppEye: { value: new THREE.Vector3().setFromMatrixPosition(source.matrixWorld) },
      ppNearFar: { value: new THREE.Vector2(source.near, source.far) },
      ppCoverage: { value: new THREE.Vector2(Math.cos(maxViewAngle * radians),
        Math.cos((maxViewAngle - featherAngle) * radians)) },
      ppBias: { value: depthBias }, ppImage: { value: texture }, ppDepth: { value: depth }
    }
  let disposed = false

  // The ink is straight-alpha sRGB. Compose it over the opaque substrate in
  // linear light; Three performs the single output transfer at the very end.
  const project = `
    vec3 sourceNdc = vPpClip.xyz / max(vPpClip.w, 1e-8);
    vec2 plateUv = sourceNdc.xy * 0.5 + 0.5;
    vec4 ink = texture2D(ppImage, plateUv);
    float sampledDepth = texture2D(ppDepth, plateUv).r;
    float nearZ = ppNearFar.x, farZ = ppNearFar.y;
    float sourceDistance = nearZ * farZ / (farZ - sampledDepth * (farZ - nearZ));
    vec3 sourceRay = normalize(ppEye - vPpWorld);
    vec3 viewRay = normalize(cameraPosition - vPpWorld);
    vec3 facing = normalize(cross(dFdx(vPpWorld), dFdy(vPpWorld)));
    float coverage = smoothstep(ppCoverage.x, ppCoverage.y, dot(sourceRay, viewRay));
    coverage *= smoothstep(0.025, 0.12, dot(sourceRay, facing));
    if (vPpClip.w <= 0.0 || any(greaterThan(abs(sourceNdc), vec3(1.0))) ||
        vPpClip.w > sourceDistance + ppBias) coverage = 0.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, coverage * ink.a);
  `
  return {
    material({ color = 0x303238, map = null, side = THREE.FrontSide } = {}) {
      if (disposed) throw new Error('This projector has been disposed.')
      const material = new THREE.MeshBasicMaterial({ color, map, side, toneMapped: false })
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms)
        shader.vertexShader = `
          uniform mat4 ppMatrix;
          varying vec4 vPpClip;
          varying vec3 vPpWorld;
        ` + shader.vertexShader.replace('#include <project_vertex>', `
          #include <project_vertex>
          vPpWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vPpClip = ppMatrix * vec4(vPpWorld, 1.0);
        `)
        shader.fragmentShader = `
          varying vec4 vPpClip;
          varying vec3 vPpWorld;
          uniform sampler2D ppImage, ppDepth;
          uniform vec3 ppEye;
          uniform vec2 ppCoverage, ppNearFar;
          uniform float ppBias;
        ` + shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + project)
      }
      material.customProgramCacheKey = () => 'projected-photograph-v1'
      materials.add(material)
      return material
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const material of materials) material.dispose()
      materials.clear()
      target.dispose()
      texture.dispose()
    }
  }
}
