import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.179.1/build/three.module.js';
import { bayLayout } from './museum-camera.js';

// Each cabinet presents two original catalogue photographs behind a shallow display reveal.
export function createShowcases(zones, add, schedule, compact, maxAnisotropy) {
  const cases = [];
  const photographs = [];
  const materials = [];
  const geometries = [];
  let disposed = false;
  const dark = new THREE.MeshStandardMaterial({ color:0x665b50, roughness:.74, metalness:.24 });
  const mat = new THREE.MeshStandardMaterial({ color:0xd9cbb9, roughness:.96 });
  materials.push(dark,mat);
  const unit = new THREE.BoxGeometry(1,1,1);
  geometries.push(unit);

  for (const [i,zone] of zones.entries()) {
    const placement = bayLayout(i).cabinet;
    const cabinet = new THREE.Group();
    cabinet.position.set(placement.x,1.53,placement.z);
    cabinet.rotation.y = placement.yaw;
    add(cabinet);
    function piece(material,x,y,z,w,h,d) {
      const mesh = new THREE.Mesh(unit,material);
      mesh.position.set(x,y,z);
      mesh.scale.set(w,h,d);
      mesh.receiveShadow = true;
      cabinet.add(mesh);
    }
    piece(dark,0,0,-.08,2.38,1.64,.18);
    piece(mat,0,0,.026,2.28,1.54,.04);
    piece(dark,0,-.85,.03,2.43,.07,.45);
    piece(dark,0,-1.15,-.085,.06,.6,.21);
    piece(dark,0,.83,.03,2.42,.066,.38);
    const images = [];
    zone.products.forEach((product, j) => {
      const material = new THREE.MeshBasicMaterial({color:0xc2b7a9,toneMapped:false});
      materials.push(material);
      const plane = new THREE.PlaneGeometry(1.035,1.29);
      geometries.push(plane);
      const frame = new THREE.Mesh(plane,material);
      frame.position.set(j === 0 ? -.56 : .56,.035,.057);
      cabinet.add(frame);
      photographs.push(frame);
      frame.userData.product = product.id;
      images.push({ product, material });
    });
    const anchor = new THREE.Vector3(0,-.86,.19);
    cabinet.updateMatrixWorld(true);
    cabinet.localToWorld(anchor);
    cases.push({ anchor, images, ready:null });
  }

  function load(index) {
    const current = cases[index];
    if (current.ready) return current.ready;
    current.ready = Promise.all(current.images.map(async ({product,material})=>{
      const image = new Image();
      image.src = product.image;
      try { await image.decode(); } catch { return; }
      if (disposed) return;
        const output = document.createElement('canvas');
        output.width = compact ? 320 : 352;
        output.height = compact ? 400 : 440;
        const context = output.getContext('2d',{alpha:false});
        const scale = Math.max(output.width/image.width,output.height/image.height);
        const [x,y] = product.position.split(' ').map((part)=>parseFloat(part)/100);
        context.drawImage(image,(output.width-image.width*scale)*x,(output.height-image.height*scale)*y,image.width*scale,image.height*scale);
        const texture = new THREE.CanvasTexture(output);
        texture.colorSpace = THREE.SRGBColorSpace;
        if (compact) texture.anisotropy = Math.min(4,maxAnisotropy);
        material.color.setHex(0xffffff);
        material.map = texture;
        material.needsUpdate = true;
        schedule();
    }));
    return current.ready;
  }

  return { cases, photographs, load, dispose() {
    disposed = true;
    geometries.forEach((geometry)=>geometry.dispose());
    materials.forEach((material)=>{material.map?.dispose();material.dispose();});
  } };
}
