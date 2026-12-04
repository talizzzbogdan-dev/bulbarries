import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.179.1/build/three.module.js';

// Closed, tapered sweeps keep the hand-shaped material continuous through each fold.
const designs = [
  { title:'Отзвук', paths:[
    { points:[[-.45,.09,.13],[-.65,.57,.11],[-.54,1.31,-.1],[.07,1.96,-.27],[.61,1.77,-.18],[.57,1.18,.12],[.19,.88,.25],[-.05,1.04,.22]], width:.29, depth:.18, twist:1.55, taper:.45 },
    { points:[[.39,.06,-.12],[.55,.47,-.13],[.38,.8,-.25],[.03,.96,-.29],[-.26,.83,-.14]], width:.17, depth:.088, twist:-1.6, taper:.65 }
  ]},
  { title:'Складка', paths:[
    { points:[[-.61,.045,.02],[-.55,.46,-.08],[-.34,1,-.28],[.15,1.5,-.35],[.62,1.64,.01],[.77,1.30,.3],[.58,.95,.28],[.11,.8,.17],[-.13,.91,.03]], width:.42, depth:.17, twist:2.55, taper:.57 },
    { points:[[.54,.09,-.18],[.25,.39,-.06],[.01,.62,.06],[-.41,.7,.25],[-.64,.53,.2]], width:.21, depth:.16, twist:-.9, taper:.63 }
  ]},
  { title:'Слои', paths:[
    { points:[[-.33,.02,.1],[-.4,.51,.04],[-.27,1.17,-.2],[.02,1.56,-.1],[.29,1.42,.19],[.24,1.16,.27]], width:.24, depth:.102, twist:2.25, taper:.60 },
    { points:[[.18,.045,.09],[.43,.44,-.055],[.30,.9,-.08],[-.06,1.12,-.24],[-.35,1.02,-.24]], width:.22, depth:.15, twist:-2.7, taper:.48 },
    { points:[[.52,.05,-.27],[.56,.36,-.4],[.44,.68,-.46],[.28,.86,-.38]], width:.16, depth:.10, twist:1.6, taper:.63 }
  ]},
  { title:'Эрозия', paths:[
    { points:[[-.6,.02,-.12],[-.63,.40,-.05],[-.42,.84,.16],[.09,1.23,.29],[.62,1.16,.09],[.76,.81,-.22],[.48,.57,-.27],[.05,.64,-.14]], width:.34, depth:.205, twist:2.1, taper:.53 },
    { points:[[.46,.06,.02],[.32,.27,.12],[.07,.42,.18],[-.21,.43,.09],[-.39,.32,-.02]], width:.23, depth:.135, twist:-1.5, taper:.5 }
  ]}
];

function modeledSurface({points,width,depth,twist,taper}) {
  const segments = 78;
  const sides = 26;
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const frames = path.computeFrenetFrames(segments);
  const position = [], uv = [], indices = [];
  const center = new THREE.Vector3();
  const surface = new THREE.Vector3();
  for (let row = 0; row <= segments; row++) {
    const t = row / segments;
    path.getPointAt(t, center);
    const envelope = Math.pow(Math.sin(Math.PI * t), taper);
    const spin = twist * t + .17*Math.sin(t*7);
    for (let col = 0; col <= sides; col++) {
      const angular = 2 * Math.PI * col / sides + spin;
      const crimp = 1+.08*Math.sin(5*angular+11*t)+.055*Math.cos(9*angular-17*t);
      const n = Math.cos(angular) * width * envelope * crimp;
      const b = Math.sin(angular) * depth * envelope * (1+.24*Math.cos(7*t+3*angular));
      surface.copy(center).addScaledVector(frames.normals[row], n).addScaledVector(frames.binormals[row], b);
      surface.y = Math.max(.002,surface.y);
      position.push(surface.x,surface.y,surface.z);
      uv.push(col/sides,t);
      if (row && col) {
        const c = row*(sides+1)+col;
        const p = c-sides-1;
        indices.push(p-1,p,c-1,p,c,c-1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const left = new THREE.Vector3(), right = new THREE.Vector3();
  for (let row=1; row<segments; row++) {
    const first = row*(sides+1), last=first+sides;
    left.fromBufferAttribute(normals,first).add(right.fromBufferAttribute(normals,last)).normalize();
    normals.setXYZ(first,left.x,left.y,left.z);
    normals.setXYZ(last,left.x,left.y,left.z);
  }
  return geometry;
}

export const exhibitTitles = designs.map(({title}) => title);

export function createExhibits(materials) {
  const geometries = [];
  const groups = designs.map((design,i) => {
    const group = new THREE.Group();
    group.rotation.y = [.18,-.34,.27,-.12][i];
    for (const profile of design.paths) {
      const geometry = modeledSurface(profile);
      geometries.push(geometry);
      const sculpture = new THREE.Mesh(geometry,materials[i]);
      sculpture.castShadow = sculpture.receiveShadow = true;
      group.add(sculpture);
    }
    return group;
  });
  return { groups, dispose:() => geometries.forEach((geometry) => geometry.dispose()) };
}
