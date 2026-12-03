import { BoxGeometry, Mesh, MeshStandardMaterial, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { RoomToysView } from './roomToysView';

const noLights = { fire: null, candle: null, tree: null };

describe('room toy highlights', () => {
  it('fades the window highlight in and out', () => {
    const view = new RoomToysView(new Scene(), new Scene(), noLights);
    expect(view.windowHover).toBe(0);
    view.setHovered('window');
    view.update(0.25);
    expect(view.windowHover).toBeGreaterThan(0.9);
    view.setHovered(null);
    view.update(0.5);
    expect(view.windowHover).toBeLessThan(0.01);
  });

  it.each([
    ['Toy_Stocking_1', 'stocking1'],
    ['Toy_Present_1', 'present1'],
  ] as const)('adds visible hover emission to %s', (node, toy) => {
    const room = new Scene();
    const sharedMaterial = new MeshStandardMaterial({ emissive: 0x000000, emissiveIntensity: 1 });
    const mesh = new Mesh(new BoxGeometry(), sharedMaterial);
    mesh.name = node;
    room.add(mesh);
    const view = new RoomToysView(new Scene(), room, noLights);
    view.update(0.25);
    expect(mesh.material.emissive.getHex()).toBe(0);
    view.setHovered(toy);
    view.update(0.25);
    expect(mesh.material.emissive.r * mesh.material.emissiveIntensity).toBeGreaterThan(0.1);
    expect(sharedMaterial.emissive.getHex()).toBe(0);
    view.setHovered(null);
    view.update(1);
    expect(mesh.material.emissive.r * mesh.material.emissiveIntensity).toBeLessThan(0.001);
  });

  it('keeps the original emission color of the lit tree bulbs', () => {
    const room = new Scene();
    const red = 0xff0000;
    const bulb = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ emissive: red }));
    bulb.name = 'Tree_Bulbs_Red';
    room.add(bulb);
    const view = new RoomToysView(new Scene(), room, noLights);
    view.update(0.25);
    const intensity = bulb.material.emissiveIntensity;
    view.setHovered('tree');
    view.update(0.25);
    expect(bulb.material.emissive.getHex()).toBe(red);
    expect(bulb.material.emissiveIntensity).toBeGreaterThan(intensity);
  });
});

it('draws both transparent pupils over their eyes and behind the window pane', () => {
  const scene = new Scene();
  const view = new RoomToysView(scene, new Scene(), noLights);
  const eyes = scene.getObjectByName('GrinchEyes');
  if (!eyes) throw new Error('Missing eyes');

  for (let i = 0; i < 3; i++) view.press('window');
  view.update(0.3);
  expect(eyes.visible).toBe(true);
  expect(eyes.children).toHaveLength(2);
  for (const eye of eyes.children) {
    const pupil = eye.children[0];
    if (!pupil) throw new Error('Missing pupil');
    expect(pupil.renderOrder).toBeGreaterThan(eye.renderOrder);
    expect(pupil.renderOrder).toBeLessThan(0);
  }
});
