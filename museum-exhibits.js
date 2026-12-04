import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.179.1/build/three.module.js';

// The V3 exhibit profiles, reconstructed from the catalogue photography.
export const exhibitTitles = ['Галька','Сфера','Семья','Валун'];
export function createExhibits({ ceramic, amber, travertine, plaster, concrete, interior }, compact) {
  const sources = [];

  function mesh(geometry, material, x = 0, y = 0, z = 0) {
    sources.push(geometry);
    const object = new THREE.Mesh(geometry, material);
    object.castShadow = true;
    object.receiveShadow = true;
    object.position.set(x, y, z);
    return object;
  }

  function roundedStone(x, y, z, width, height, depth, material) {
    const stone = mesh(new THREE.SphereGeometry(1, compact ? 24 : 36, compact ? 16 : 24), material, x, y, z);
    stone.scale.set(width, height, depth);
    return stone;
  }

  function lathe(profile, material, segments = 64) {
    return mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), compact ? Math.round(segments * .625) : segments), material);
  }

  const pendants = new THREE.Group();
  for (const [x, z, scale, height] of [[-.43,.12,1,1.22],[.46,-.18,.79,1.64],[-.12,-.55,.7,1.88]]) {
    const pendant = new THREE.Group();
    const shade = lathe([[0, .66],[.115,.65],[.145,.62],[.225,.49],[.295,.29],[.337,.1],
      [.345,.04],[.318,.023],[.307,.09],[.254,.26],[.18,.46],[.08,.61],[0,.61]], ceramic);
    pendant.add(shade);
    const inner = lathe([[0,.087],[.262,.087],[.296,.063],[.286,.051],[0,.051]], amber);
    pendant.add(inner);
    for (const [i, radius] of [.19,.197,.181,.164,.123].entries()) {
      const bead = roundedStone(0, .72+i*.119, 0, radius, .073, radius*.96, ceramic);
      bead.rotation.z = Math.sin(i*3.1)*.14;
      pendant.add(bead);
    }
    pendant.position.set(x,height,z);
    pendant.scale.setScalar(scale);
    const cableLength = 6 - height - 1.25*scale;
    const cable = mesh(new THREE.CylinderGeometry(.010,.010,cableLength,8),ceramic,x,6-cableLength/2,z);
    pendants.add(pendant,cable);
  }
  const table = new THREE.Group();
  const top = lathe([[0,1.26],[.86,1.26],[.965,1.272],[1.01,1.31],[1.01,1.368],
    [.986,1.403],[.94,1.415],[0,1.415]], travertine);
  table.add(top);
  table.add(
    roundedStone(-.19,.346,.08,.42,.385,.39,travertine),
    roundedStone(.29,.83,.03,.325,.31,.32,travertine),
    roundedStone(-.17,1.102,0,.235,.21,.23,travertine)
  );
  table.rotation.y = -.22;

  const family = new THREE.Group();
  const curves = [
    [0,.08],[.045,.108],[.16,.135],[.29,.134],[.42,.105],[.53,.125],
    [.62,.173],[.69,.164],[.733,.088],[.79,.069],[.83,.099],[.89,.121],[.96,.099],[1,.018]
  ];
  const silhouette = new THREE.SplineCurve(curves.map(([h,r])=>new THREE.Vector2(r,h)));
  function figure(scale, x, z, rotation) {
    const geometry = new THREE.LatheGeometry(silhouette.getPoints(compact ? 38 : 53), compact ? 96 : 192);
    const positions = geometry.attributes.position;
    for (let i=0; i<positions.count; i++) {
      const y = positions.getY(i);
      const angle = Math.atan2(positions.getZ(i), positions.getX(i));
      const groove = (.007 + .013 * Math.sin(Math.PI * y)) * (1 - Math.cos(angle*24 + y*.45)) * .5;
      const radius = Math.max(.001, Math.hypot(positions.getX(i),positions.getZ(i))-groove);
      positions.setXYZ(i,Math.cos(angle)*radius,y,Math.sin(angle)*radius*.84);
    }
    geometry.computeVertexNormals();
    const model = mesh(geometry,plaster,x,0,z);
    model.rotation.y = rotation;
    model.scale.setScalar(scale);
    family.add(model);
  }
  figure(1.63,.18,-.21,.2);
  figure(1.06,-.34,.04,-.3);
  figure(.85,-.03,.31,.32);
  figure(.64,.36,.25,-.2);

  const planters = new THREE.Group();
  const potProfile = [[0,.014],[.28,.014],[.386,.038],[.438,.104],[.472,.246],[.493,.49],
    [.492,.683],[.478,.715],[.445,.719],[.425,.692],[.424,.54],[.395,.29],[.32,.115],[0,.10]];
  for (const [x, z, s, tilt] of [[-.43,.32,.78,.08],[.16,-.33,1.4,-.17],[.63,.28,.96,.01]]) {
    const vessel = lathe(potProfile,concrete,96);
    const pos = vessel.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const angle = Math.atan2(pos.getZ(i),pos.getX(i));
      const ripple = 1+.017*Math.sin(angle*5+y*7)+.009*Math.cos(angle*11-y*11);
      pos.setX(i,pos.getX(i)*ripple);
      pos.setZ(i,pos.getZ(i)*ripple);
      if (y>.68) pos.setY(i,y+.005*Math.cos(angle*4+tilt));
    }
    vessel.geometry.computeVertexNormals();
    vessel.position.set(x,0,z);
    vessel.scale.setScalar(s);
    vessel.rotation.y = tilt;
    const soil = roundedStone(x,.14*s,z,.32*s,.023*s,.32*s,interior);
    planters.add(vessel,soil);
  }

  return { groups:[pendants,table,family,planters], dispose() {
    sources.forEach((geometry) => geometry.dispose());
  } };
}
