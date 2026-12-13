import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
  audios,
  FakeAudioElement,
  FakeMediaStream,
  gains,
  removeFromPage,
  storage,
} from "./dom";

// an older settings record, written before the master volume existed
storage.set(
  "gainshark-settings",
  JSON.stringify({ boosts: { "user-2": 180 }, limiter: true }),
);

const settings = await import("../src/client/settings");
const { getEngine } = await import("../src/client/engine");
const engine = getEngine();

const stored = () => JSON.parse(storage.get("gainshark-settings")!);

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** what Sharkord does when it renders a voice */
const play = async (userId: number, volume: number) => {
  const el = new FakeAudioElement();

  el.dataset.userId = String(userId);
  audios.push(el);
  el.srcObject = new FakeMediaStream();
  el.volume = volume;
  await tick();

  return el;
};

describe("settings", () => {
  test("an older record loads at 100%", () => {
    expect(settings.getSettings().master).toBe(100);
    expect(settings.getSettings().boosts).toEqual({ "user-2": 180 });
  });

  test("master is clamped, rounded and stored", () => {
    settings.setMaster(140);
    expect(settings.getSettings().master).toBe(100);
    settings.setMaster(-5);
    expect(stored().master).toBe(0);
    settings.setMaster(59.6);
    expect(stored().master).toBe(60);
    settings.setMaster(Number.NaN);
    expect(stored().master).toBe(60);
    expect(stored().boosts).toEqual({ "user-2": 180 });
    settings.setMaster(100);
  });
});

describe("engine", () => {
  // the values the fake element really holds, without the engine's getters
  let real: PropertyDescriptor;

  beforeAll(() => {
    real = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "volume")!;
  });

  beforeEach(() => {
    engine.stop();
    audios.length = 0;
    gains.length = 0;
    settings.setMaster(100);
    engine.start();
  });

  afterAll(() => engine.stop());

  const heard = (el: FakeAudioElement) => real.get!.call(el) as number;
  const gain = () => gains.at(-1)!.gain.value;

  test("scales a voice and restores it exactly at 100%", async () => {
    const el = await play(1, 0.37);

    settings.setMaster(60);
    expect(heard(el)).toBeCloseTo(0.222);
    expect(el.volume).toBe(0.37);

    settings.setMaster(100);
    expect(heard(el)).toBe(0.37);
  });

  test("keeps the factor when Sharkord changes a volume", async () => {
    settings.setMaster(50);
    const el = await play(1, 0.8);

    expect(heard(el)).toBeCloseTo(0.4);
    el.volume = 0.6;
    expect(heard(el)).toBeCloseTo(0.3);
    expect(el.volume).toBe(0.6);
  });

  test("scales the gain of a boosted voice", async () => {
    const el = await play(2, 1);

    expect(gain()).toBeCloseTo(1.8);
    settings.setMaster(60);
    expect(gain()).toBeCloseTo(1.08);
    el.muted = true;
    expect(gain()).toBe(0);
    el.muted = false;
    expect(gain()).toBeCloseTo(1.08);
    settings.setMaster(100);
    expect(gain()).toBeCloseTo(1.8);
  });

  test("scales a boosted voice that Sharkord turns down", async () => {
    settings.setMaster(50);
    const el = await play(2, 1);

    el.volume = 0.4;
    expect(heard(el)).toBeCloseTo(0.2);
    expect(el.muted).toBe(false);
    el.volume = 1;
    expect(gain()).toBeCloseTo(0.9);
  });

  test("leaves plugin streams alone", async () => {
    settings.setMaster(30);
    const el = new FakeAudioElement();

    el.dataset.streamId = "7";
    audios.push(el);
    el.volume = 0.5;
    await tick();
    settings.setMaster(20);

    expect(heard(el)).toBe(0.5);
  });

  test("hands back Sharkord's values when the plugin stops", async () => {
    const quiet = await play(1, 0.5);
    const boosted = await play(2, 1);

    settings.setMaster(40);
    engine.stop();

    expect(quiet.volume).toBe(0.5);
    expect(boosted.volume).toBe(1);
    expect(boosted.muted).toBe(false);
  });

  test("does not scale twice when an element comes back", async () => {
    settings.setMaster(50);
    const el = await play(1, 0.8);

    el.isConnected = false;
    removeFromPage();
    expect(el.volume).toBe(0.8);

    el.isConnected = true;
    el.srcObject = new FakeMediaStream();
    await tick();
    expect(heard(el)).toBeCloseTo(0.4);
  });
});
