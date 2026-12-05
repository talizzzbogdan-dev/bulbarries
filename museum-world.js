import { renderQuality } from './museum-quality.js';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.179.1/build/three.module.js';

import { createExhibits } from './museum-exhibits.js';
import { createShowcases } from './museum-showcases.js';
import { bayLayout, sampleCamera } from './museum-camera.js';

function stoneMaps(renderer, kind, size, compact) {
  const albedo = new Uint8Array(size * size * 4);
  const relief = new Uint8Array(albedo.length);
  const byte = (value) => Math.round(THREE.MathUtils.clamp(value,0,255));
  const palettes = {
    limestone:[210,207,197],
    travertine:[202,188,166],
    plaster:[226,222,210],
    black:[91,84,78],
    concrete:[155,147,133]
  };
  const base = palettes[kind];
  function hash(x,y) {
    let n = Math.imul(x + 41, 374761393) ^ Math.imul(y + 101, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  function noise(x,y,period) {
    const gx=Math.floor(x), gy=Math.floor(y);
    const sx=THREE.MathUtils.smoothstep(x-gx,0,1), sy=THREE.MathUtils.smoothstep(y-gy,0,1);
    const ax = gx % period, bx = (gx+1) % period;
    const ay = gy % period, by = (gy+1) % period;
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(hash(ax,ay),hash(bx,ay),sx),
      THREE.MathUtils.lerp(hash(ax,by),hash(bx,by),sx),sy
    );
  }
  for (let y=0;y<size;y++) {
    for (let x=0;x<size;x++) {
      const u=x/size, v=y/size;
      const cloud=noise(u*9,v*9,9)-.5;
      const grit=noise(u*64,v*64,64)-.5;
      const grain=hash(x,y)-.5;
      const seam = kind === 'travertine'
        ? Math.sin(v*78+noise(u*5,v*5,5)*9+cloud*2)*(2+5*noise(u*12,v*12,12))
        : 0;
      const pore=(kind==='travertine'||kind==='concrete') && grit<-.28 && grain<-.05 ? 22 : 0;
      const tone=cloud*18+grit*10+grain*5+seam-pore;
      const i=(y*size+x)*4;
      albedo[i]=byte(base[0]+tone);
      albedo[i+1]=byte(base[1]+tone);
      albedo[i+2]=byte(base[2]+tone);
      albedo[i+3]=255;
      const bump=byte(149+cloud*30+grit*52+grain*33-pore*1.55);
      relief[i]=relief[i+2]=bump;
      relief[i+1]=byte(195+grit*65+grain*34+pore);
      relief[i+3]=255;
    }
  }
  function texture(pixels,colorSpace,anisotropy) {
    const result=new THREE.DataTexture(pixels,size,size);
    result.colorSpace=colorSpace;
    result.wrapS=result.wrapT=THREE.RepeatWrapping;
    result.magFilter=THREE.LinearFilter;
    result.minFilter=THREE.LinearMipmapLinearFilter;
    result.generateMipmaps=true;
    result.anisotropy=Math.min(anisotropy,renderer.capabilities.getMaxAnisotropy());
    result.needsUpdate=true;
    return result;
  }
  const map=texture(albedo,THREE.SRGBColorSpace,compact ? 8 : 4);
  const bumpMap=texture(relief,THREE.NoColorSpace,4);
  return {map,bumpMap,roughnessMap:bumpMap};
}

function reflectedLight(renderer, size) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x444344);
  const geometry = new THREE.PlaneGeometry(1,1);
  const materials=[];
  for (const [x,y,z,w,h,intensity,color] of [
    [-5,9,3,7,5,4,0xffeee0], [4,4,-5,6,6,1.8,0xf5f2eb], [0,5,8,7,5,1.1,0xe6edf7],
    [0,-5,0,14,14,.32,0xc0ad98]
  ]) {
    const material=new THREE.MeshBasicMaterial({color,toneMapped:false});
    material.color.multiplyScalar(intensity);
    materials.push(material);
    const panel=new THREE.Mesh(geometry,material);
    panel.position.set(x,y,z);
    panel.scale.set(w,h,1);
    panel.lookAt(0,0,0);
    studio.add(panel);
  }
  const generator=new THREE.PMREMGenerator(renderer);
  const environment=generator.fromScene(studio,.08,.2,25,{size});
  generator.dispose();
  geometry.dispose();
  materials.forEach((material)=>material.dispose());
  return environment;
}

export async function createMuseum(canvas, zones, schedule, yieldFrame, signal) {
  await yieldFrame();
  const interim = [];
  const own = (resource) => {
    interim.push(resource);
    return resource;
  };
  const compact = canvas.clientWidth < 768;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'low-power' });
  const cancel = () => {
    interim.forEach(resource=>resource.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  };
  signal.addEventListener('abort',cancel,{once:true});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0xe4dfd5);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  await yieldFrame();
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xd9d3c8, 0.012);
  const environment = own(reflectedLight(renderer,compact ? 128 : 256));
  scene.environment = environment.texture;
  scene.environmentIntensity = .59;
  await yieldFrame();
  const camera = new THREE.PerspectiveCamera(54, 1, 0.08, 95);
  const textures = new Map();
  const materials = [];
  function stone(kind, properties) {
    if(!textures.has(kind)) {
      const maps=stoneMaps(renderer,kind,compact ? (kind === 'travertine' ? 320 : 256) : 384,compact);
      textures.set(kind,maps);
      own(maps.map);own(maps.bumpMap);
    }
    const material=new THREE.MeshStandardMaterial({...textures.get(kind), ...properties});
    materials.push(own(material));
    return material;
  }
  function surface(properties) {
    const material = new THREE.MeshStandardMaterial(properties);
    materials.push(own(material));
    return material;
  }
  const wall = stone('limestone', { roughness:1, bumpScale:.045, side:THREE.DoubleSide });
  const trim = stone('limestone', { color:0xf4eee2, roughness:.92, bumpScale:.027 });
  const floor = stone('travertine', { color:0xcac5bb, roughness:.86, bumpScale:compact ? .011 : .022 });
  const slate = stone('concrete', { color:0x9f958a, roughness:1, bumpScale:.045 });
  const ceiling = stone('plaster', { color:0xf0f0ec, roughness:1, bumpScale:.034, side:THREE.DoubleSide });
  await yieldFrame();
  const ceramic = stone('black', { color:0x797470, roughness:.91, bumpScale:.036 });
  const travertine = stone('travertine', { roughness:.85, bumpScale:.051 });
  const plaster = stone('plaster', { roughness:.96, bumpScale:.019 });
  const concrete = stone('concrete', { color:0xd9cbb9, roughness:1, bumpScale:.095 });
  const skylight = surface({ color:0xffe6c1, emissive:0xffe8c1, emissiveIntensity:1.75, roughness:.9 });
  const contactPixels = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const radius = Math.hypot((x + .5) / 32 - 1, (y + .5) / 32 - 1);
      const alpha = Math.exp(-5 * radius * radius) * (1 - THREE.MathUtils.smoothstep(radius,.63,1));
      contactPixels.set([32,23,17,Math.round(115*alpha)],(y*64+x)*4);
    }
  }
  const contactMap = new THREE.DataTexture(contactPixels,64,64);
  contactMap.colorSpace = THREE.SRGBColorSpace;
  contactMap.magFilter = THREE.LinearFilter;
  contactMap.needsUpdate = true;
  const contactMaterial = new THREE.MeshBasicMaterial({ map:contactMap, transparent:true, depthWrite:false });
  materials.push(own(contactMaterial));
  own(contactMap);
  const contactPlane = own(new THREE.PlaneGeometry(1,1));
  const exhibit = own(createExhibits({ ceramic, amber:skylight, travertine, plaster, concrete, interior:ceramic },compact));
  const showcases = own(createShowcases(zones, (cabinet) => scene.add(cabinet), schedule, compact, renderer.capabilities.getMaxAnisotropy()));
  const box = own(new THREE.BoxGeometry(1,1,1));
  const geometries = new Set([box,contactPlane]);

  // Static architecture shares the same meshes and materials inside each bay.
  // Local batches retain frustum culling while avoiding one draw call per stone block.
  const batches = new Map();
  const architecture = [];
  function block(x, y, z, width, height, depth, material = wall) {
    const bay = Math.floor((z+4)/9);
    const key = material.id+':'+bay;
    if (!batches.has(key)) batches.set(key,{material,stones:[]});
    batches.get(key).stones.push([x,y,z,width,height,depth]);
  }

  function buildArchitecture() {
    const transform = new THREE.Object3D();
    for (const { material, stones } of batches.values()) {
      const row = new THREE.InstancedMesh(box,material,stones.length);
      stones.forEach(([x,y,z,w,h,d],i)=>{
        transform.position.set(x,y,z);
        transform.scale.set(w,h,d);
        transform.updateMatrix();
        row.setMatrixAt(i,transform.matrix);
      });
      row.computeBoundingSphere();
      row.receiveShadow=true;
      architecture.push(own(row));
      scene.add(row);
    }
    batches.clear();
  }

  function contact(x,y,z,width,depth) {
    const mesh = new THREE.Mesh(contactPlane,contactMaterial);
    mesh.position.set(x,y+.002,z);
    mesh.scale.set(width,depth,1);
    mesh.rotation.x = -Math.PI/2;
    scene.add(mesh);
  }

  function plinthAt(x,z,width,height,material) {
    const depth = 1.94;
    const inset = .014;
    const shape = new THREE.Shape();
    shape.moveTo(-width/2+inset,-depth/2+inset);
    shape.lineTo(width/2-inset,-depth/2+inset);
    shape.lineTo(width/2-inset,depth/2-inset);
    shape.lineTo(-width/2+inset,depth/2-inset);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth:height-2*inset,steps:1,bevelEnabled:true,bevelThickness:inset,bevelSize:inset,bevelSegments:2
    });
    const uv = geometry.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)/2,uv.getY(i)/2);
    geometries.add(own(geometry));
    const mesh = new THREE.Mesh(geometry,material);
    mesh.rotation.x = -Math.PI/2;
    mesh.position.set(x,inset,z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }

  function arch(radius, thickness, depth, z) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, radius + thickness, 0, Math.PI, false);
    shape.lineTo(-radius, 0);
    shape.absarc(0, 0, radius, Math.PI, 0, true);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled:false, curveSegments:24 });
    geometries.add(own(geometry));
    const mesh = new THREE.Mesh(geometry, trim);
    mesh.position.set(0, 6, z);
    scene.add(mesh);
  }

  scene.add(new THREE.HemisphereLight(0xf6f2e9, 0x807469, 0.85));
  const daylight = new THREE.DirectionalLight(0xf8f2e5, 1.05);
  daylight.position.set(-5, 14, 6);
  scene.add(daylight);

  const vaultGeometry = new THREE.CylinderGeometry(5.35, 5.35, 46, 32, 1, true, Math.PI / 2, Math.PI);
  geometries.add(own(vaultGeometry));
  const vault = new THREE.Mesh(vaultGeometry, ceiling);
  vault.rotation.x = Math.PI / 2;
  vault.position.set(0, 6, -17);
  scene.add(vault);

  block(0, compact ? -.17 : -.15, -17, 15, 0.3, 46, slate);
  const tileColumns = 7;
  const tileRows = 29;
  const tiles = own(new THREE.InstancedMesh(box, floor, tileColumns * tileRows));
  const tile = new THREE.Object3D();
  tile.scale.set(2.132, 0.05, 1.582);
  for (let row = 0; row < tileRows; row++) {
    for (let column = 0; column < tileColumns; column++) {
      tile.position.set(-6.4 + column * 2.15, -0.023, 5 - row * 1.6);
      tile.updateMatrix();
      tiles.setMatrixAt(row * tileColumns + column, tile.matrix);
    }
  }
  tiles.receiveShadow = true;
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
  block(0, 5.9, -39.7, 12, 12, 0.5, ceiling);
  block(0, 2.85, -39.36, 3.4, 5.7, 0.3, slate);
  block(0, 2.67, -39.15, 3.02, 5.34, 0.25, trim);
  for (const side of [-1,1]) {
    const frameX=side*5.96;
    for(let i=0;i<4;i++) {
      const z=-2.6-i*9;
      block(frameX,2.52,z,.09,4.64,4.78,ceiling);
      block(side*5.89,.21,z,.28,.40,4.96,trim);
      block(side*5.86,4.95,z,.30,.23,5.08,trim);
      for(const edge of [-1,1]) block(side*5.87,2.58,z+edge*2.39,.24,4.7,.15,trim);
    }
  }

  const levels = [.38,.47,.65,.36];
  for (let i = 0; i < 4; i++) {
    const { side, sculpture:{ x, z } } = bayLayout(i);
    const level = levels[i];
    const wide = [2.26,2.37,1.72,2.85][i];
    plinthAt(x,z,wide,level,i===2?slate:trim);
    block(x,.025,z,wide+.045,.05,1.98,slate);
    contact(x,level,z,1.38,1.04);
    const object = exhibit.groups[i];
    object.position.set(x,i===0?0:level,z);
    scene.add(object);

    block(x,5.96,z,.54,.11,2.3,slate);
    block(x,5.895,z,.41,.023,2.12,skylight);
    const beam = new THREE.SpotLight(i===0?0xffead9:0xfff0de,112,19,.49,.79,2);
    beam.position.set(x-side*.95,5.97,z+1.12);
    beam.target.position.set(x,level+.44,z);
    beam.castShadow = true;
    const shadowSize = compact ? 256 : 512;
    beam.shadow.mapSize.set(shadowSize,shadowSize);
    beam.shadow.camera.near=.7;
    beam.shadow.camera.far=12;
    beam.shadow.normalBias=.025;
    beam.shadow.bias=-.0002;
    scene.add(beam,beam.target);

  }

  buildArchitecture();
  scene.updateMatrixWorld(true);
  scene.matrixWorldAutoUpdate = false;
  await yieldFrame();
  try {
    await renderer.compileAsync(scene,camera);
    if (signal.aborted) throw signal.reason;
  } catch (error) {
    signal.removeEventListener('abort',cancel);
    if (!signal.aborted) cancel();
    throw error;
  }
  signal.removeEventListener('abort',cancel);

  let width = 0;
  let height = 0;
  let pixelRatio = 0;
  const quality = renderQuality((settings)=>{
    // On LITE keep the key shadows on exhibits and the existing contact decals.
    // Large architectural surfaces skip the shadow lookups first.
    for (const batch of architecture) batch.receiveShadow=settings.roomShadows;
    tiles.receiveShadow=settings.roomShadows;
    schedule();
  },{desktop:!compact});

  function draw(position, stamp = performance.now()) {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight) return;
    quality.sample(position,stamp);
    const settings=quality.current();
    canvas.dataset.renderQuality=settings.name;
    const dpr = Math.min(window.devicePixelRatio || 1,settings.dpr);
    if (width !== nextWidth || height !== nextHeight || pixelRatio !== dpr) {
      const reshaped = width !== nextWidth || height !== nextHeight;
      width = nextWidth;
      height = nextHeight;
      pixelRatio = dpr;
      renderer.setDrawingBufferSize(width,height,pixelRatio);
      if (reshaped) {
        camera.aspect = width / height;
        const portraitFov = THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(25.5))/camera.aspect));
        camera.fov = Math.min(101,Math.max(55,portraitFov));
        camera.updateProjectionMatrix();
      }
    }
    const { index, attention, y, z, target } = sampleCamera(position, zones.length);
    camera.position.set(0,y,z);
    camera.lookAt(target.x,target.y,target.z);
    showcases.load(index);
    if (index+1 < zones.length) showcases.load(index+1);
    if (index > 0) showcases.load(index-1);
    renderer.render(scene, camera);
    return { index, attention };
  }

  const picker = new THREE.Raycaster();
  const point = new THREE.Vector2();
  const projected = new THREE.Vector3();
  return { draw, warm:index=>showcases.load(index),
    plaque(index) {
      projected.copy(showcases.cases[index].anchor).project(camera);
      return { x:(projected.x+1)*50, y:(1-projected.y)*50 };
    },
    pick(clientX,clientY) {
      const area = canvas.getBoundingClientRect();
      point.set((clientX-area.left)/area.width*2-1,-((clientY-area.top)/area.height*2-1));
      picker.setFromCamera(point,camera);
      return picker.intersectObjects(showcases.photographs)[0]?.object.userData.product;
    },
    dispose() {
    quality.dispose();
    tiles.dispose();
    architecture.forEach((batch)=>batch.dispose());
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach(({map,bumpMap})=>{map.dispose();bumpMap.dispose();});
    exhibit.dispose();
    showcases.dispose();
    environment.dispose();
    contactMap.dispose();
    scene.traverse((object)=>object.shadow?.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  } };
}
