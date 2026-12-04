import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.179.1/build/three.module.js';

function stoneTexture() {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 1931;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const pore = seed / 4294967296;
      const sediment = Math.sin(y / 11 + 0.9 * Math.sin(x / 38)) * 3;
      const grain = pore < 0.022 ? -22 : (pore - 0.5) * 9;
      const value = 228 + sediment + grain;
      const i = (y * size + x) * 4;
      pixels.set([value + 7, value + 1, value - 8, 255], i);
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function createMuseum(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.setClearColor(0xe4d8c6);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xdac6aa, 0.023);
  const camera = new THREE.PerspectiveCamera(51, 1, 0.08, 95);
  const mineral = stoneTexture();
  const wall = new THREE.MeshStandardMaterial({ color:0xd9c5a6, map:mineral, roughness:0.91, side:THREE.DoubleSide });
  const trim = new THREE.MeshStandardMaterial({ color:0xe8d7bb, map:mineral, roughness:0.78 });
  const floor = new THREE.MeshStandardMaterial({ color:0xa48d76, map:mineral, roughness:0.75 });
  const shadow = new THREE.MeshBasicMaterial({ color:0x624b38, transparent:true, opacity:0.16, depthWrite:false });
  const slate = new THREE.MeshStandardMaterial({ color:0x92755e, roughness:0.93 });
  const skylight = new THREE.MeshBasicMaterial({ color:0xfff0d7 });
  const box = new THREE.BoxGeometry(1,1,1);
  const disc = new THREE.CircleGeometry(1, 40);
  const geometries = new Set([box, disc]);
  const materials = [wall, trim, floor, shadow, slate, skylight];

  function block(x, y, z, width, height, depth, material = wall) {
    const mesh = new THREE.Mesh(box, material);
    mesh.scale.set(width, height, depth);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }

  function arch(radius, thickness, depth, z) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, radius + thickness, 0, Math.PI, false);
    shape.lineTo(-radius, 0);
    shape.absarc(0, 0, radius, Math.PI, 0, true);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled:false, curveSegments:24 });
    geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, trim);
    mesh.position.set(0, 6, z);
    scene.add(mesh);
  }

  scene.add(new THREE.HemisphereLight(0xffefd7, 0x7d685b, 1.74));
  const daylight = new THREE.DirectionalLight(0xffebcc, 1.95);
  daylight.position.set(-5, 14, 6);
  scene.add(daylight);

  const vaultGeometry = new THREE.CylinderGeometry(5.35, 5.35, 46, 32, 1, true, Math.PI / 2, Math.PI);
  geometries.add(vaultGeometry);
  const vault = new THREE.Mesh(vaultGeometry, wall);
  vault.rotation.x = Math.PI / 2;
  vault.position.set(0, 6, -17);
  scene.add(vault);

  block(0, -0.15, -17, 15, 0.3, 46, slate);
  const tileColumns = 7;
  const tileRows = 29;
  const tiles = new THREE.InstancedMesh(box, floor, tileColumns * tileRows);
  const tile = new THREE.Object3D();
  tile.scale.set(2.132, 0.05, 1.582);
  for (let row = 0; row < tileRows; row++) {
    for (let column = 0; column < tileColumns; column++) {
      tile.position.set(-6.4 + column * 2.15, -0.023, 5 - row * 1.6);
      tile.updateMatrix();
      tiles.setMatrixAt(row * tileColumns + column, tile.matrix);
    }
  }
  scene.add(tiles);

  for (let section = 0; section <= 4; section++) {
    const z = 3 - section * 9;
    arch(5.08, 0.27, 0.68, z);
    arch(5.02, 0.09, 0.1, z - 0.02);
    for (const side of [-1, 1]) {
      const x = side * 4.94;
      block(x, 2.98, z + 0.32, 0.75, 5.96, 0.75, trim);
      block(x, 0.2, z + 0.32, 1.01, 0.4, 1.01, trim);
      block(x, 5.79, z + 0.32, 1.03, 0.29, 1.03, trim);
      block(side * 5.48, 5.95, z - 4.14, 0.72, 0.37, 8.92, trim);
      block(side * 6.12, 3.03, z - 4.14, 0.26, 6.1, 8.92);
    }
  }
  block(0, 4.6, -39.7, 12, 9.2, 0.5);
  block(0, 2.8, -39.36, 3.3, 5.6, 0.3, slate);
  block(0, 2.67, -39.15, 3.02, 5.34, 0.25, trim);

  const waypoints = [];
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -2.6 - i * 9;
    const x = side * 3.67;
    const plinth = block(x, 0.52, z, 2.02, 1.04, 1.92, trim);
    plinth.rotation.y = side * 0.04;
    block(x, 0.04, z, 2.16, 0.08, 2.05, slate);

    const contact = new THREE.Mesh(disc, shadow);
    contact.rotation.x = -Math.PI / 2;
    contact.scale.set(1.7, 1.36, 1);
    contact.position.set(x + 0.12, 0.006, z - 0.12);
    scene.add(contact);

    block(x, 6.02, z, 1.34, 0.12, 3.3, slate);
    block(x, 5.952, z, 1.14, 0.03, 3.08, skylight);
    const beam = new THREE.SpotLight(0xffe6c1, 87, 22, 0.41, 0.83, 2);
    beam.position.set(x - side * 0.6, 5.92, z + 0.8);
    beam.target.position.set(x, 0.22, z);
    scene.add(beam, beam.target);
    waypoints.push({
      eye:new THREE.Vector3(-side * 0.42, 2.25, z + 4.25),
      target:new THREE.Vector3(x * 0.56, 2.7, z - 2.2)
    });
  }

  const eye = new THREE.Vector3();
  const target = new THREE.Vector3();
  let width = 0;
  let height = 0;

  function draw(position) {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight) return;
    if (width !== nextWidth || height !== nextHeight) {
      width = nextWidth;
      height = nextHeight;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 680 ? 1.35 : 1.6));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = width < 680 ? 68 : 51;
      camera.updateProjectionMatrix();
    }
    const a = Math.floor(position);
    const b = Math.min(a + 1, waypoints.length - 1);
    const distance = position - a;
    const steering = THREE.MathUtils.smoothstep(distance, 0, 1);
    eye.lerpVectors(waypoints[a].eye, waypoints[b].eye, distance);
    target.lerpVectors(waypoints[a].target, waypoints[b].target, steering);
    if (width < 680) {
      target.x *= 1.7;
      target.z += 1.15;
    }
    camera.position.copy(eye);
    camera.lookAt(target);
    renderer.render(scene, camera);
  }

  return { draw, dispose() {
    tiles.dispose();
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    mineral.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  } };
}
