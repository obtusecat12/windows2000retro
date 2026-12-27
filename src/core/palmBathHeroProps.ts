import * as THREE from 'three';
import {bridge} from './palmObjects';
import type { Fittings } from './palmFittings';
import { PalmBathMaterialLibrary } from './palmBathMaterials';
import { PalmBathTextureSet } from './palmBathTextures';


/**
 * Builds an artisanal embossed cold-process olive-oat bar soap resting on a crackle-glazed fluted stoneware dish.
 */
export function buildArtisanSoapOnDish(
  mats: PalmBathMaterialLibrary,
  scale = 1.0,
): THREE.Group {
  const grp = new THREE.Group();

  const dishMat = mats.pbr('soapDish', {
    normalStrength: 0.78,
    clearcoat: 0.52,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.72,
  });
  const soapMat = mats.pbr('oliveSoap', {
    normalStrength: 1.05,
    clearcoat: 0.16,
    clearcoatRoughness: 0.44,
    envMapIntensity: 0.42,
  });

  // Hand-thrown shallow oval crackle stoneware soap dish
  const dishProfile = [
    new THREE.Vector2(0.0, 0.004),
    new THREE.Vector2(0.042, 0.0),
    new THREE.Vector2(0.056, 0.004),
    new THREE.Vector2(0.068, 0.018),
    new THREE.Vector2(0.065, 0.022),
    new THREE.Vector2(0.054, 0.012),
    new THREE.Vector2(0.0, 0.008),
  ];
  const dishGeo = new THREE.LatheGeometry(dishProfile, 32);
  const dish = new THREE.Mesh(dishGeo, dishMat);
  dish.scale.set(1.24, 1.0, 0.90);
  dish.castShadow = true;
  dish.receiveShadow = true;
  grp.add(dish);

  // 3 tiny raised stoneware drainage ridges inside the dish
  for (const rz of [-0.018, 0.0, 0.018]) {
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0026, 0.072, 8), dishMat);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, 0.010, rz);
    grp.add(ridge);
  }

  // Sculpted pillow-beveled hand-cut cold-process olive soap bar with centered embossed botanical leaf!
  const sw = 0.082;
  const sd = 0.056;
  const r = 0.011;
  const shape = new THREE.Shape();
  shape.moveTo(-sw * 0.5 + r, -sd * 0.5);
  shape.lineTo(sw * 0.5 - r, -sd * 0.5);
  shape.quadraticCurveTo(sw * 0.5, -sd * 0.5, sw * 0.5, -sd * 0.5 + r);
  shape.lineTo(sw * 0.5, sd * 0.5 - r);
  shape.quadraticCurveTo(sw * 0.5, sd * 0.5, sw * 0.5 - r, sd * 0.5);
  shape.lineTo(-sw * 0.5 + r, sd * 0.5);
  shape.quadraticCurveTo(-sw * 0.5, sd * 0.5, -sw * 0.5, sd * 0.5 - r);
  shape.lineTo(-sw * 0.5, -sd * 0.5 + r);
  shape.quadraticCurveTo(-sw * 0.5, -sd * 0.5, -sw * 0.5 + r, -sd * 0.5);

  const soapGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 4,
    curveSegments: 8,
  });
  soapGeo.center();
  soapGeo.rotateX(-Math.PI / 2);
  // Map clean planar top-down UVs [0..1] so the embossed leaf sits dead-center on the soap top!
  const sp = soapGeo.attributes.position as THREE.BufferAttribute;
  const suv = new Float32Array(sp.count * 2);
  for (let i = 0; i < sp.count; i++) {
    const px = sp.getX(i);
    const pz = sp.getZ(i);
    suv[i * 2] = THREE.MathUtils.clamp(px / (sw + 0.012) + 0.5, 0, 1);
    suv[i * 2 + 1] = THREE.MathUtils.clamp(1.0 - (pz / (sd + 0.012) + 0.5), 0, 1);
  }
  soapGeo.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2));
  soapGeo.computeVertexNormals();

  const soap = new THREE.Mesh(soapGeo, soapMat);
  soap.position.set(0.002, 0.024, 0.001);
  soap.rotation.y = 0.09;
  soap.castShadow = true;
  grp.add(soap);

  grp.scale.setScalar(scale);
  return grp;
}

/**
 * Builds a small amber glass essential-oil dropper bottle for the vanity corner.
 */
export function buildEssentialOilDropper(mats: PalmBathMaterialLibrary): THREE.Group {
  const grp = new THREE.Group();
  const amberMat = mats.plain(
    { color: 0x3b1c0a, roughness: 0.08, metalness: 0.03, clearcoat: 1.0, clearcoatRoughness: 0.05 },
    0.5,
  );
  const rubberMat = mats.plain({ color: 0x202224, roughness: 0.68, metalness: 0.02 }, 0.45);
  const labelMat = mats.pbr('bathoilLabel', { normalStrength: 0.5 });

  const prof = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.017, 0),
    new THREE.Vector2(0.019, 0.005),
    new THREE.Vector2(0.019, 0.056),
    new THREE.Vector2(0.013, 0.068),
    new THREE.Vector2(0.008, 0.074),
    new THREE.Vector2(0.008, 0.082),
  ];
  grp.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 20), amberMat));
  const lbl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0195, 0.0195, 0.036, 20, 1, true, -Math.PI * 0.6, Math.PI * 1.2),
    labelMat,
  );
  lbl.position.y = 0.030;
  grp.add(lbl);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.012, 14), rubberMat);
  cap.position.y = 0.084;
  grp.add(cap);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 12, 10), rubberMat);
  bulb.scale.set(1, 1.85, 1);
  bulb.position.y = 0.098;
  grp.add(bulb);
  return grp;
}

// =================================================================================================
/**
 * Organically displaced bulbous Mediterranean natural sea sponge geometry (replaces flat dodecahedron!).
 */
function createOrganicSeaSpongeGeometry(radius = 0.036): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.sqrt(x * x + y * y + z * z) + 1e-6;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const bump =
      1.0 +
      0.16 * Math.sin(nx * 5.2 + ny * 3.8) * Math.cos(nz * 4.6) +
      0.09 * Math.cos(nx * 11.0 - nz * 9.5 + ny * 7.2) +
      0.045 * Math.sin(ny * 16.0 + nx * 14.0);
    // Flatten bottom gently where sponge rests on teak caddy
    const sx = x * bump * 1.18;
    let sy = y * bump * 0.74;
    if (sy < -radius * 0.45) sy = -radius * 0.45 + (sy + radius * 0.45) * 0.25;
    const sz = z * bump * 1.02;
    pos.setXYZ(i, sx, sy, sz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the upgraded beveled honey-teak bath caddy ("搁板") with museum-grade individually textured &
 * spa items: speckled stoneware candle, engraved bath-oil bottle, spiral waffle towel,
 * organic sea sponge, embossed olive soap on stoneware dish, and emerald bath-salt jar with wooden scoop!
 */
export function buildDetailedBathCaddy(
  mats: PalmBathMaterialLibrary,
  fittings:Fittings,
  brassMat: THREE.MeshPhysicalMaterial,
  brushedBrassMat: THREE.MeshPhysicalMaterial,
): { group: THREE.Group; candleFlame: THREE.Group; candleLight: THREE.PointLight } {
  const group = new THREE.Group();

  const woodMat = new THREE.MeshPhysicalMaterial({...fittings.surface('stool')});
  bridge(group,fittings);
  // 2. Hand-Thrown Speckled Stoneware Beeswax Candle (LatheGeometry + melted wax pool + braided wick + dual-layer flame)
  const candleGroup = new THREE.Group();
  candleGroup.position.set(-0.032, 0.020, 0.065);
  const stonewareMat = mats.pbr('candleStoneware', {
    normalStrength: 0.92,
    clearcoat: 0.28,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.52,
  });
  const cupProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.030, 0.0),
    new THREE.Vector2(0.033, 0.008),
    new THREE.Vector2(0.038, 0.034),
    new THREE.Vector2(0.039, 0.064),
    new THREE.Vector2(0.037, 0.072),
    new THREE.Vector2(0.033, 0.070),
    new THREE.Vector2(0.032, 0.056),
  ];
  const candleCup = new THREE.Mesh(new THREE.LatheGeometry(cupProfile, 26), stonewareMat);
  candleCup.castShadow = true;
  candleGroup.add(candleCup);

  const waxMat = mats.plain(
    {
      color: 0xf7e4b6,
      emissive: 0xff9b38,
      emissiveIntensity: 0.48,
      roughness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    },
    0.45,
  );
  const waxPool = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.032, 0.008, 22), waxMat);
  waxPool.position.y = 0.061;
  candleGroup.add(waxPool);

  const wickCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.064, 0),
    new THREE.Vector3(0.001, 0.072, 0.001),
    new THREE.Vector3(0.003, 0.077, 0.001),
  ]);
  const wickMat = mats.plain({ color: 0x261d16, roughness: 0.9 }, 0.3);
  candleGroup.add(new THREE.Mesh(new THREE.TubeGeometry(wickCurve, 8, 0.0014, 6, false), wickMat));

  const candleFlame = new THREE.Group();
  candleFlame.position.set(0.002, 0.078, 0.001);
  const flameProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.0075, 0.007),
    new THREE.Vector2(0.0092, 0.015),
    new THREE.Vector2(0.0055, 0.028),
    new THREE.Vector2(0.0, 0.039),
  ];
  const outerFlame = new THREE.Mesh(
    new THREE.LatheGeometry(flameProfile, 14),
    new THREE.MeshBasicMaterial({ color: 0xffcf6e, transparent: true, opacity: 0.90 }),
  );
  outerFlame.userData.skipLocalBake = true;
  const innerFlame = new THREE.Mesh(
    new THREE.LatheGeometry(flameProfile, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff8dc }),
  );
  innerFlame.scale.set(0.54, 0.62, 0.54);
  innerFlame.position.y = 0.002;
  innerFlame.userData.skipLocalBake = true;
  candleFlame.add(outerFlame, innerFlame);
  candleGroup.add(candleFlame);

  const candleLight = new THREE.PointLight(0xffb454, 0.62, 2.8, 1.8);
  candleLight.position.set(0, 0.145, 0);
  candleGroup.add(candleLight);
  group.add(candleGroup);

  // 3. Sculpted Emerald-Glass Apothecary Bath-Oil Bottle with Engraved Parchment Label + Cork & Brass Stopper
  const oilGroup = new THREE.Group();
  oilGroup.position.set(0.056, 0.020, -0.068);
  const oilGlassMat = mats.plain(
    {
      color: 0x1d684a,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.84,
      envMapIntensity: 1.35,
    },
    0.48,
  );
  const oilProfile = [
    new THREE.Vector2(0.0, 0.002),
    new THREE.Vector2(0.026, 0.0),
    new THREE.Vector2(0.030, 0.006),
    new THREE.Vector2(0.030, 0.084),
    new THREE.Vector2(0.027, 0.098),
    new THREE.Vector2(0.013, 0.112),
    new THREE.Vector2(0.012, 0.128),
    new THREE.Vector2(0.015, 0.132),
    new THREE.Vector2(0.011, 0.134),
  ];
  const oilBottle = new THREE.Mesh(new THREE.LatheGeometry(oilProfile, 24), oilGlassMat);
  oilBottle.castShadow = true;
  oilGroup.add(oilBottle);

  // Engraved Victorian "HERBAL BATH ELIXIR" paper label wrapped around bottle belly
  const oilLabelMat = new THREE.MeshStandardMaterial({...fittings.surface('oil'),side:THREE.DoubleSide});
  const oilLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0306, 0.0306, 0.053, 40, 1, true, -1.23, 2.46),
    oilLabelMat,
  );
  oilLabel.position.y = 0.046;
  oilLabel.rotation.y = -.44;
  oilGroup.add(oilLabel);

  // Cork collar + turned brass finial stopper
  const corkMat = mats.plain({ color: 0xa47b52, roughness: 0.88, metalness: 0.0 }, 0.55);
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0095, 0.014, 14), corkMat);
  cork.position.y = 0.137;
  oilGroup.add(cork);
  const stopperBall = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 16, 14), brushedBrassMat);
  stopperBall.scale.set(1, 0.86, 1);
  stopperBall.position.y = 0.152;
  oilGroup.add(stopperBall);
  group.add(oilGroup);

  // The terry roll is fitted by floorLinens with the other cloth meshes.
  const ribbonMat = mats.plain({ color: 0x5c7264, roughness: 0.86, sheen: 0.4 }, 0.55);
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.0042, 8, 28), ribbonMat);
  ribbon.rotation.y = Math.PI / 2;
  ribbon.position.set(0.0, 0.060, -0.245);
  group.add(ribbon);

  // 5. Handcrafted Embossed Herbal Soap Bar on Mini Crackle Stoneware Soap Dish
  const caddySoap = buildArtisanSoapOnDish(mats, 0.86);
  caddySoap.position.set(0.046, 0.020, 0.215);
  caddySoap.rotation.y = 0.24;
  group.add(caddySoap);

  // 6. Organically Sculpted Mediterranean Honeycomb Sea Sponge
  const spongeMat = mats.pbr('sponge', {
    normalStrength: 1.25,
  });
  const sponge = new THREE.Mesh(createOrganicSeaSpongeGeometry(0.036), spongeMat);
  sponge.position.set(-0.056, 0.043, 0.228);
  sponge.rotation.y = 0.6;
  sponge.castShadow = true;
  group.add(sponge);

  // 7. Miniature Bath-Salt Glass Jar with Sparkling Emerald Crystals & Carved Wooden Scoop
  const jarGroup = new THREE.Group();
  jarGroup.position.set(-0.052, 0.020, -0.095);
  const clearJarMat = mats.plain(
    { color: 0xdcece6, roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.45 },
    0.45,
  );
  const saltMat = new THREE.MeshStandardMaterial({...fittings.surface('salt')});
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.0237,.0023,8,40),clearJarMat);
  rim.rotation.x=Math.PI/2;rim.position.y=.048;jarGroup.add(rim);
  const stones=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.0031,0),saltMat,52);
  for(let i=0;i<52;i++){
    const r=.019*Math.sqrt(i/52),a=i*2.399;
    stones.setMatrixAt(i,new THREE.Matrix4().makeRotationX(i).setPosition(r*Math.cos(a),.037+.001*Math.cos(i*9),r*Math.sin(a)));
  }
  jarGroup.add(stones);
  const jarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.048, 20), clearJarMat);
  jarBody.position.y = 0.024;
  jarGroup.add(jarBody);
  const saltFill = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.034, 18), saltMat);
  saltFill.position.y = 0.019;
  jarGroup.add(saltFill);
  const scoopHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0032, 0.055, 8), woodMat);
  scoopHandle.position.set(0.008, 0.050, 0.0);
  scoopHandle.rotation.z = -0.58;
  jarGroup.add(scoopHandle);
  group.add(jarGroup);

  group.traverse(o=>{
    if(o instanceof THREE.Mesh&&!o.name){
      const groupName=o.parent===oilGroup?'Bath oil':o.parent===jarGroup?'Bath salts':o.parent===candleGroup?'Candle':'Accessories';
      o.name='Caddy | '+groupName;
    }
  });
  return { group, candleFlame, candleLight };
}
