const baySpacing = 9;
const firstBay = -2.6;
const approach = .44;
const departure = .51;

export function bayLayout(index) {
  const side = index % 2 === 0 ? -1 : 1;
  const z = firstBay - index * baySpacing;
  return {
    side,
    sculpture: { x:side*3.67, z:z+1.40 },
    cabinet: { x:side*4.25, z:z-2.37, yaw:-side*.68 }
  };
}

export function railProgress(progress, count) {
  return -approach + progress * (count - 1 + approach + departure);
}

export function stopProgress(index, count) {
  return (index + approach) / (count - 1 + approach + departure);
}

export function nearestStop(position, count) {
  return Math.min(count - 1, Math.max(0, Math.round(position)));
}

export function sampleCamera(position, count) {
  const index = nearestStop(position, count);
  const bay = bayLayout(index);
  // A positive derivative everywhere keeps forward and reverse motion on the same rail.
  const forward = position - .112 * Math.sin(2 * Math.PI * position);
  const z = firstBay + 4.42 - forward * baySpacing;
  const y = 2.12;
  const distanceFromStop = Math.abs(position - index);
  const ramp = Math.max(0,Math.min(1,(distanceFromStop-.195)/(.435-.195)));
  const attention = 1 - ramp*ramp*ramp*(ramp*(ramp*6-15)+10);
  const facingSculpture = Math.atan2(bay.sculpture.x,z-bay.sculpture.z);
  const facingCabinet = Math.atan2(bay.cabinet.x,z-bay.cabinet.z);
  const yaw = (facingSculpture+facingCabinet)*.5*attention;
  const pitch = -.164*attention;
  return {
    index, attention, z, y,
    target:{
      x:Math.sin(yaw)*Math.cos(pitch),
      y:y+Math.sin(pitch),
      z:z-Math.cos(yaw)*Math.cos(pitch)
    }
  };
}
