/** just enough of the browser for the engine and the settings to run in Bun */

class FakeMediaElement {
  #volume = 1;
  #muted = false;
  #srcObject: unknown = null;
  isConnected = true;
  dataset: Record<string, string> = {};
  parentElement = null;

  get volume() {
    return this.#volume;
  }
  set volume(value: number) {
    if (!(value >= 0 && value <= 1)) throw new RangeError("IndexSizeError");
    this.#volume = value;
  }
  get muted() {
    return this.#muted;
  }
  set muted(value: boolean) {
    this.#muted = value;
  }
  get srcObject() {
    return this.#srcObject;
  }
  set srcObject(value: unknown) {
    this.#srcObject = value;
  }
}

class FakeAudioElement extends FakeMediaElement {}

class FakeMediaStream {
  getAudioTracks() {
    return [{}];
  }
}

const node = () => ({ connect() {}, disconnect() {} });
const param = (value = 0) => ({
  value,
  setTargetAtTime(target: number) {
    this.value = target;
  },
});

const gains: { gain: ReturnType<typeof param> }[] = [];

class FakeAudioContext {
  state = "running";
  currentTime = 0;
  destination = node();
  createMediaStreamSource() {
    return node();
  }
  createGain() {
    const gain = { ...node(), gain: param(1) };

    gains.push(gain);

    return gain;
  }
  createDynamicsCompressor() {
    return {
      ...node(),
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    };
  }
  close() {
    return Promise.resolve();
  }
}

type TMutations = { removedNodes: unknown[] }[];

/** tells the engine's observer that something left the page */
const observers: ((mutations: TMutations) => void)[] = [];
const removeFromPage = () =>
  observers.forEach((notify) => notify([{ removedNodes: [{}] }]));

const storage = new Map<string, string>();
const audios: FakeAudioElement[] = [];

Object.assign(globalThis, {
  window: {
    addEventListener() {},
    removeEventListener() {},
  },
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  },
  document: {
    body: {},
    querySelectorAll: (selector: string) =>
      selector === "audio" ? audios.filter((el) => el.isConnected) : [],
  },
  MutationObserver: class {
    constructor(private callback: (mutations: TMutations) => void) {}
    observe() {
      observers.push(this.callback);
    }
    disconnect() {}
  },
  HTMLMediaElement: FakeMediaElement,
  HTMLAudioElement: FakeAudioElement,
  MediaStream: FakeMediaStream,
  AudioContext: FakeAudioContext,
});

export {
  audios,
  FakeAudioElement,
  FakeMediaStream,
  gains,
  removeFromPage,
  storage,
};
