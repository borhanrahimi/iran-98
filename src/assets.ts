import * as T from "three";
import { createCharacter, type Look } from "./characters/character";
import { contactMaterial, contactPlane } from "./environment/contact";
import { DETAIL_LAYER } from "./environment/kit";
import type { Clock } from "./environment/kit";

export function createAssets(scene: T.Scene) {
  /** Seconds since startup, for water, wind and clouds. */
  const clock: Clock = { value: 0 };

  function mesh(
    geo: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    parent: T.Object3D = scene,
  ) {
    const m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ color, flatShading: true }),
    );
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function box(
    w: number,
    h: number,
    d: number,
    c: number,
    x: number,
    y: number,
    z: number,
    parent: T.Object3D = scene,
  ) {
    return mesh(new T.BoxGeometry(w, h, d), c, x, y, z, parent);
  }

  const shade = contactMaterial();

  /** Adds a rigged character. It must stay a direct child of the scene. */
  function person(look: Look | undefined, x: number, z: number) {
    const rig = createCharacter(look);
    rig.body.position.set(x, 0, z);
    rig.body.userData.moving = true;
    const contact = new T.Mesh(contactPlane, shade);
    contact.scale.set(0.94, 1, 0.69);
    contact.layers.set(DETAIL_LAYER);
    rig.body.add(contact);
    scene.add(rig.body);
    return rig;
  }

  async function loadGLB(url: string) {
    const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
    return new GLTFLoader().loadAsync(url);
  }

  return { mesh, box, person, loadGLB, clock };
}

export type Assets = ReturnType<typeof createAssets>;
