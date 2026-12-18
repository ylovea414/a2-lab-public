
			import * as THREE from 'three';
import { SpatialEffects } from '../v4/spatial-effects.js';
import { setupPortfolio } from './projects.js';
import { setupInterface } from '../v5/interface.js';
import { elementLight } from '../v16/light.js';
import { connectSourceExits, connectVenueSound } from '../v16/venues.js';
import { projects } from '../catalog.js';
import { connectRoutes } from '../links.js';
import { released } from '../content.js';
import { setupTimeline } from '../v7/timeline.js';
import { experiments, setupPlayground } from '../v8/playground.js';
import { candidates, setupCemetery } from '../v9/cemetery.js';
import { renderArchive } from '../v6/archive.js';
import { Experience } from '../v4/experience.js';

			import { createCameraReset, resetTrackballMomentum } from './view-reset.js';
import TWEEN from 'three/addons/libs/tween.module.js';
			import { TrackballControls } from 'three/addons/controls/TrackballControls.js';
			import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';

			const logoPositions = [[5, 2], [6, 2], [7, 2], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [3, 5], [4, 5], [5, 5], [7, 5], [8, 5], [9, 5], [2, 6], [3, 6], [4, 6], [5, 6], [7, 6], [8, 6], [9, 6], [10, 6], [2, 7], [3, 7], [4, 7], [8, 7], [9, 7], [10, 7], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [6, 8], [7, 8], [8, 8], [9, 8], [10, 8], [11, 8], [1, 9], [2, 9], [3, 9], [4, 9], [5, 9], [6, 9], [7, 9], [8, 9], [9, 9], [10, 9], [11, 9], [0, 10], [1, 10], [2, 10], [3, 10], [9, 10], [10, 10], [11, 10], [12, 10], [0, 11], [1, 11], [2, 11], [3, 11], [9, 11], [10, 11], [11, 11], [12, 11], [0, 12], [1, 12], [2, 12], [3, 12], [9, 12], [10, 12], [11, 12], [12, 12], [0, 13], [1, 13], [2, 13], [3, 13], [9, 13], [10, 13], [11, 13], [12, 13], [15, 0], [16, 0], [17, 0], [18, 0], [19, 0], [20, 0], [21, 0], [15, 1], [16, 1], [20, 1], [21, 1], [19, 2], [20, 2], [21, 2], [17, 3], [18, 3], [19, 3], [20, 3], [21, 3], [15, 4], [16, 4], [17, 4], [15, 5], [16, 5], [17, 5], [18, 5], [19, 5], [20, 5], [21, 5]];


			let camera, scene, renderer;
			let controls;
let effects, portfolio, experience, timeline, playground, cemetery, viewReset, morphView;
let observedMode, updateElementLight;
let activeLayout = "table", busyUntil = 0;
const bases = [];
const slotProjects = Array(118).fill(null);
for (const project of projects) slotProjects[project.slot] = project;

			const objects = [];
			const targets = { table: [], sphere: [], helix: [], grid: [] };

			init();
			animate();

			function init() {

				camera = new THREE.PerspectiveCamera( 40, window.innerWidth / window.innerHeight, 1, 10000 );
				camera.position.z = 3000;

				scene = new THREE.Scene();

				// table

				for ( let i = 0; i < logoPositions.length; i ++ ) {

					const element = document.createElement( 'div' );
					const project = slotProjects[i];
                    element.className = project ? 'element project' : 'element auxiliary';
                    element.dataset.index = i;
                    if (project) {
                        element.tabIndex = 0;
                        element.setAttribute('role', 'button');
                        element.setAttribute('aria-label', project.name);
                    }
                    const tint = i % 3 === 0 ? '244,169,208' : '185,160,255';
                    const opacity = project ? .32 + Math.random() * .12 : .09 + Math.random() * .10;
                    element.style.backgroundColor = `rgba(${tint},${opacity})`;

                    const number = document.createElement('div');
                    number.className = 'number';
                    number.textContent = i + 1;
                    element.appendChild(number);

                    const symbol = document.createElement('div');
                    symbol.className = 'symbol';
                    symbol.textContent = project?.symbol ?? ['✳','·','＋','◇','∗','○','⋮','✧'][i % 8];
                    element.appendChild(symbol);

                    const details = document.createElement('div');
                    details.className = 'details';
                    if (project) details.append(project.name, document.createElement('br'), project.category);
                    element.appendChild(details);

                    const objectCSS = new CSS3DObject( element );
					objectCSS.position.x = Math.random() * 4000 - 2000;
					objectCSS.position.y = Math.random() * 4000 - 2000;
					objectCSS.position.z = Math.random() * 4000 - 2000;
					scene.add( objectCSS );

					objects.push( objectCSS );
 const base = new THREE.Object3D(); base.position.copy(objectCSS.position); bases.push(base);

					//

					const object = new THREE.Object3D();
					object.position.x = ( logoPositions[ i ][ 0 ] - 10.5 ) * 145;
					object.position.y = ( 6.5 - logoPositions[ i ][ 1 ] ) * 185;
					object.position.z = - 1510;

					targets.table.push( object );

				}

				// sphere

				const vector = new THREE.Vector3();

				for ( let i = 0, l = objects.length; i < l; i ++ ) {

					const phi = Math.acos( - 1 + ( 2 * i ) / l );
					const theta = Math.sqrt( l * Math.PI ) * phi;

					const object = new THREE.Object3D();

					object.position.setFromSphericalCoords( 800, phi, theta );

					vector.copy( object.position ).multiplyScalar( 2 );

					object.lookAt( vector );

					targets.sphere.push( object );

				}

				// helix

				for ( let i = 0, l = objects.length; i < l; i ++ ) {

					const theta = i * 0.175 + Math.PI;
					const y = - ( i * 8 ) + 450;

					const object = new THREE.Object3D();

					object.position.setFromCylindricalCoords( 900, theta, y );

					vector.x = object.position.x * 2;
					vector.y = object.position.y;
					vector.z = object.position.z * 2;

					object.lookAt( vector );

					targets.helix.push( object );

				}

				// grid

				for ( let i = 0; i < objects.length; i ++ ) {

					const object = new THREE.Object3D();

					object.position.x = ( ( i % 5 ) * 400 ) - 800;
					object.position.y = ( - ( Math.floor( i / 5 ) % 5 ) * 400 ) + 800;
					object.position.z = ( Math.floor( i / 25 ) ) * 1000 - 2000;

					targets.grid.push( object );

				}

				//

				renderer = new CSS3DRenderer();
 // CSS3D focus must not scroll the viewport when a work flies toward the viewer.
 renderer.domElement.style.overflow = "clip";
				renderer.setSize( window.innerWidth, window.innerHeight );
				document.getElementById( 'container' ).appendChild( renderer.domElement );

				//

				controls = new TrackballControls( camera, renderer.domElement );
				controls.minDistance = 500;
				controls.maxDistance = 6000;
				

				const buttonTable = document.getElementById( 'table' );
				buttonTable.addEventListener( 'click', function () {

					switchLayout("table");

				} );

				const buttonSphere = document.getElementById( 'sphere' );
				buttonSphere.addEventListener( 'click', function () {

					switchLayout("sphere");

				} );

				const buttonHelix = document.getElementById( 'helix' );
				buttonHelix.addEventListener( 'click', function () {

					switchLayout("helix");

				} );

				const buttonGrid = document.getElementById( 'grid' );
				buttonGrid.addEventListener( 'click', function () {

					switchLayout("grid");

				} );

				effects = new SpatialEffects(objects, bases, camera);

 let appendCaseLink;
 const experimentOffset = 100, cemeteryOffset = 108;
 const allEntries = slotProjects.slice();
 experiments.forEach((item,index)=>allEntries[experimentOffset+index]=item);
 candidates.forEach((item,index)=>allEntries[cemeteryOffset+index]=item);
 const navigationProjects = [];
 for (const project of projects) navigationProjects[project.slot] = project;
 portfolio = setupPortfolio({
   projects: allEntries, objects, bases, camera, controls, effects,
   isBusy: () => performance.now() < busyUntil,
   canOpen: i => experience?.mode === 'normal' && (cemetery?.active ? cemetery.canOpen(i)
    : playground?.active ? i >= experimentOffset && i < experimentOffset + experiments.length
    : Boolean(slotProjects[i]) && timeline.canOpen(i)),
   renderDetail: (container, i) => {
     const project = allEntries[i];
     if (cemetery?.active && cemetery.renderDetail(container,i)) return true;
     renderArchive(container, project, () => openMorph(project));
     if (slotProjects[i]) appendCaseLink(container, project, 'archive');
     return true;
   },
   onLight: i => { timeline?.pause(); experience.sound.play('light', i); },
 });
 experience = new Experience({objects,bases,camera,controls,effects,portfolio,targets,transform,isBusy:()=>performance.now()<busyUntil,lock:ms=>busyUntil=performance.now()+ms});
 connectVenueSound(experience.sound);
 connectSourceExits();
 function openMorph(project) {
   experience.enter(project.morph.pose);
   if (experience.mode !== 'morph') return;
   portfolio.state.morphSelected = project.slot;
   const actions = document.querySelector('#morph-case');
   actions.replaceChildren();
   appendCaseLink(actions, project, 'morph');
 }
 function selectWork(slot) {
   if (performance.now() < busyUntil) {
     TWEEN.removeAll();
     bases.forEach((base, i) => base.copy(targets[activeLayout][i], false));
     busyUntil = 0;
   }
   effects.reset();
   portfolio.openDetail(slot);
 }
 setupInterface({
   works: projects,
   canBrowse: () => experience.mode === 'normal' && !portfolio.isOpen() && !playground?.active && !cemetery?.active,
   selectWork: index => { if (timeline.canOpen(projects[index].slot)) selectWork(projects[index].slot); },
 });
 const free = () => experience.mode === 'normal' && !portfolio.isOpen();
 const clearPreview = () => { portfolio.state.hover = -1; document.querySelector('#preview').hidden = true; };
 const move = (poses, layout) => {
   clearPreview();
   if (layout) return switchLayout(layout);
   effects.reset();
   experience.sound.play('layout');
   busyUntil = performance.now() + 1800;
   transform(poses, 900);
 };
 timeline = setupTimeline({projects:navigationProjects,history:released('history'), objects, getLayout:()=>activeLayout,
   restoreLayout:switchLayout, canToggle:()=>free()&&!playground?.active&&!cemetery?.active,clearPreview});
 playground = setupPlayground({objects,projectCount:experimentOffset,getLayout:()=>activeLayout,
   canToggle:()=>free()&&!timeline.inspect().active&&!cemetery?.active,move});
 cemetery = setupCemetery({objects,offset:cemeteryOffset,getLayout:()=>activeLayout,
   canToggle:()=>free()&&!timeline.inspect().active&&!playground.active,move,openDetail:index=>portfolio.openDetail(index)});
 appendCaseLink = connectRoutes({portfolio, experience, selectWork});
 const requestedRoom=new URLSearchParams(location.search).get('room');
 if(location.hash==='#playground'||requestedRoom==='playground'){
  document.querySelector('#nav-playground').click();
  playground.enter();
 }
 if(requestedRoom==='time-machine'){
  document.querySelector('#nav-archive').click();
  document.querySelector('#time-toggle').click();
 }
 updateElementLight = elementLight(document.querySelector('#container'), objects,
   () => experience.mode === 'normal' && !portfolio.isOpen() && !document.querySelector('dialog[open]'),
   i => Boolean(slotProjects[i]) && objects[i].element.getAttribute('aria-disabled') !== 'true' && !playground?.active && !cemetery?.active && timeline.canOpen(i));
 viewReset = createCameraReset(camera, controls, () => resetTrackballMomentum(controls), () => {
  portfolio.updateSavedView?.();
});
document.addEventListener('a2-venue-enter', () => {
  viewReset.cancel();
  effects.pointer = null;
});
document.addEventListener('a2-reset-view', () => {
  if (['genesis', 'returning'].includes(experience.mode)) return;
  const home = ['morph', 'secret'].includes(experience.mode) && morphView
    ? morphView
    : { position: new THREE.Vector3(0, 0, 3000), target: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), zoom: 1 };
  viewReset.start(home);
});
window.addEventListener( 'resize', onWindowResize );

			}

			function switchLayout(name) {
 if(cemetery?.active || playground?.active || portfolio?.isOpen() || (experience && experience.mode!=="normal")) return;
 experience?.sound.play("layout");
 activeLayout=name;
 document.querySelectorAll('.layouts button').forEach(button => {
   button.setAttribute('aria-pressed', String(button.id === name));
 });
 effects?.reset(); busyUntil=performance.now()+4000;
 transform(targets[name],2000);
}
function transform( targets, duration ) {

				TWEEN.removeAll();

				for ( let i = 0; i < objects.length; i ++ ) {

					const object = bases[ i ];
					const target = targets[ i ];
new TWEEN.Tween(object.scale).to({x:target.scale.x,y:target.scale.y,z:target.scale.z},Math.random()*duration+duration).easing(TWEEN.Easing.Exponential.InOut).start();

					new TWEEN.Tween( object.position )
						.to( { x: target.position.x, y: target.position.y, z: target.position.z }, Math.random() * duration + duration )
						.easing( TWEEN.Easing.Exponential.InOut )
						.start();

					new TWEEN.Tween( object.rotation )
						.to( { x: target.rotation.x, y: target.rotation.y, z: target.rotation.z }, Math.random() * duration + duration )
						.easing( TWEEN.Easing.Exponential.InOut )
						.start();

				}

				new TWEEN.Tween( this )
					.to( {}, duration * 2 )
					
					.start();

			}

			function onWindowResize() {

				camera.aspect = window.innerWidth / window.innerHeight;
				camera.updateProjectionMatrix();

				renderer.setSize( window.innerWidth, window.innerHeight );

				render();

			}

			function animate() {

				requestAnimationFrame( animate );
 if (document.querySelector('#records[open], #lens[open], #mini-computer[open]')) return;

				experience?.update(performance.now());

 TWEEN.update(); timeline?.update(performance.now());

				if (observedMode !== experience.mode) {
  if (['morph', 'secret'].includes(experience.mode)) {
    morphView = { position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone(), zoom: camera.zoom };
  }
  if (experience.mode === 'returning') viewReset?.cancel();
  observedMode = experience.mode;
}
if (!viewReset?.update(performance.now()) && controls.enabled && experience.mode !== 'returning') controls.update();
 effects?.update(performance.now(), portfolio?.state);
 render();

			}

			function render() {

				renderer.render( scene, camera );
 updateElementLight?.(performance.now(), camera);

			}

