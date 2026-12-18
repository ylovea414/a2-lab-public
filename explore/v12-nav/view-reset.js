import * as THREE from 'three';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function resetTrackballMomentum(controls) {
  // The pinned TrackballControls version keeps these accumulators across update().
  controls._lastAngle = 0;
  controls._lastRollAngle = 0;
  controls._movePrev.copy(controls._moveCurr);
  controls._zoomStart.copy(controls._zoomEnd);
  controls._panStart.copy(controls._panEnd);
  controls._touchZoomDistanceStart = controls._touchZoomDistanceEnd;
}

export function resetOrbitMomentum(controls) {
  const camera = controls.object;
  const previous = camera.position.clone();
  const center = controls.target.clone();
  const damping = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  camera.position.copy(previous);
  controls.target.copy(center);
  camera.lookAt(center);
  controls.enableDamping = damping;
}

export function createCameraReset(camera, controls, clearMomentum, onComplete) {
  let motion;
  const direction = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const upRotation = new THREE.Quaternion();
  const identity = new THREE.Quaternion();

  function start(home) {
    clearMomentum();
    const offset = camera.position.clone().sub(controls.target);
    const finish = home.position.clone().sub(home.target);
    const from = offset.clone().normalize();
    motion = {
      home, started: performance.now(), from,
      toRotation: new THREE.Quaternion().setFromUnitVectors(from, finish.clone().normalize()),
      up: camera.up.clone(),
      upTo: new THREE.Quaternion().setFromUnitVectors(camera.up.clone().normalize(), home.up.clone().normalize()),
      target: controls.target.clone(), radius: offset.length(), finalRadius: finish.length(), zoom: camera.zoom,
    };
  }

  function update(now) {
    if (!motion) return false;
    const { home, started, from, toRotation, up, upTo, target, radius, finalRadius, zoom } = motion;
    const elapsed = reducedMotion.matches ? 1 : THREE.MathUtils.clamp((now - started) / 600, 0, 1);
    const eased = elapsed * elapsed * (3 - 2 * elapsed);
    controls.target.lerpVectors(target, home.target, eased);
    rotation.slerpQuaternions(identity, toRotation, eased);
    upRotation.slerpQuaternions(identity, upTo, eased);
    direction.copy(from).applyQuaternion(rotation);
    camera.position.copy(controls.target).addScaledVector(direction, THREE.MathUtils.lerp(radius, finalRadius, eased));
    camera.up.copy(up).applyQuaternion(upRotation);
    camera.zoom = THREE.MathUtils.lerp(zoom, home.zoom, eased);
    if (elapsed === 1) {
      controls.target.copy(home.target);
      camera.position.copy(home.position);
      camera.up.copy(home.up);
      camera.zoom = home.zoom;
      clearMomentum();
      motion = undefined;
    }
    camera.lookAt(controls.target);
    camera.updateProjectionMatrix();
    if (elapsed === 1) onComplete?.();
    return true;
  }

  return { start, update, cancel: () => { motion = undefined; clearMomentum(); } };
}

function requestReset() {
  const dialog = document.querySelector('dialog[open]');
  if (dialog?.id === 'lens' && !dialog.querySelector('#lens-view').hidden) {
    const slider = dialog.querySelector('#lens-zoom');
    slider.value = 1;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    dialog.querySelector('#lens-photo-scroll').scrollTo({ left: 0, top: 0 });
    return;
  }
  if (dialog?.matches('#records, #mini-computer') ||
      dialog?.id === 'lens' && dialog.querySelector('#lens-view').hidden) {
    dialog.dispatchEvent(new Event('a2-venue-reset-view'));
    return;
  }
  if (dialog?.id === 'maker') dialog.dispatchEvent(new Event('a2-reset-view'));
  else if (!dialog) document.dispatchEvent(new Event('a2-reset-view'));
}

document.querySelector('#nav-view-reset').onclick = requestReset;
window.addEventListener('keydown', event => {
  if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
      event.key.toLowerCase() !== 'r' ||
      event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
  if (document.body.classList.contains('genesis')) return;
  event.preventDefault();
  requestReset();
}, true);
