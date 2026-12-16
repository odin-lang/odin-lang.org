// Run with node --test tests/gallery-videos.test.mjs (Node 22.7+).
import test from "node:test";
import assert from "node:assert/strict";
import { setupGalleryVideos } from "../themes/odin/static/js/gallery-videos.js";

// A controllable media clock lets us test stalls independently of page frame rate.
function simulate(t, { type = "4g", cores = 8, memory = 8, saveData = false, reduced = false } = {}) {
    const connection = Object.assign(new EventTarget(), { effectiveType: type, saveData });
    const preference = Object.assign(new EventTarget(), { matches: reduced });
    const videos = Array.from({ length: 4 }, () => Object.assign(new EventTarget(), {
        dataset: { original: "full" },
        parentElement: { classList: { add() {}, remove() {} } },
        closest: () => new EventTarget(),
        getAttribute(name) { return name === "src" ? this.src : name.slice(-3); },
        removeAttribute(name) { delete this[name]; },
        currentTime: 0, readyState: 4, total: 0, dropped: 0,
        getVideoPlaybackQuality() { return { totalVideoFrames: this.total, droppedVideoFrames: this.dropped }; },
        play() { this.paused = false; return Promise.resolve(); },
        pause() { this.paused = true; },
        load() {}
    }));
    let now = 1, notify, frame;
    const globals = {
        document: Object.assign(new EventTarget(), { querySelectorAll: () => videos }),
        navigator: { connection, deviceMemory: memory, hardwareConcurrency: cores },
        performance: { now: () => now },
        matchMedia: query => query.includes("data") ? preference : new EventTarget(),
        addEventListener() {},
        IntersectionObserver: class {
            constructor(callback) { notify = callback; }
            observe() {}
        },
        requestAnimationFrame(callback) { frame = callback; return 1; },
        cancelAnimationFrame() { frame = null; }
    };
    for (const [name, value] of Object.entries(globals)) {
        const original = Object.getOwnPropertyDescriptor(globalThis, name);
        Object.defineProperty(globalThis, name, { value, configurable: true });
        t.after(() => {
            if (original) Object.defineProperty(globalThis, name, original);
            else delete globalThis[name];
        });
    }
    setupGalleryVideos();
    const refresh = () => notify(videos.map(target => ({ target, intersectionRatio: 1 })));
    refresh();
    const sources = () => videos.map(v => v.src).filter(Boolean);
    function advance(ms, { interval = 16, stalled = false, drop = false } = {}) {
        const end = now + ms;
        for (; now < end; now += interval) {
            for (const v of videos) {
                if (v.paused || !v.src || stalled) continue;
                v.currentTime += interval / 1000;
                v.total++;
                if (drop && v.total % 5 === 0) v.dropped++;
            }
            frame?.(now);
        }
        return sources();
    }
    function change(properties) {
        Object.assign(connection, properties);
        connection.dispatchEvent(new Event("change"));
        return sources();
    }
    return { videos, sources, advance, change, refresh };
}

test("2G and Data Saver prevent requests and stop existing streams", t => {
    const env = simulate(t, { type: "slow-2g" });
    assert.deepEqual(env.advance(20000), []);
    assert.deepEqual(env.change({ effectiveType: "2g" }), []);
    assert.deepEqual(env.change({ effectiveType: "4g" }), Array(4).fill("384"));
    assert.deepEqual(env.change({ saveData: true }), []);
    assert.deepEqual(env.change({ saveData: false, effectiveType: "3g" }), ["256"]);
    assert.deepEqual(env.change({ effectiveType: "slow-2g" }), []);
});

test("reduced data prevents even initial video requests", t => {
    assert.deepEqual(simulate(t, { reduced: true }).sources(), []);
});

for (const profile of [{ cores: 2 }, { memory: 2 }, { type: null, cores: null, memory: null }]) {
    test("limited or unknown hardware ramps up after actual progress " + JSON.stringify(profile), t => {
        const env = simulate(t, profile);
        assert.deepEqual(env.sources(), ["256", "256"]);
        assert.equal(env.advance(4200).length, 3);
        assert.equal(env.advance(4200).length, 4);
        assert.deepEqual(env.advance(10500), Array(4).fill("384"));
    });
}

test("a fast page with stalled media backs off and later probes for recovery", t => {
    const env = simulate(t, { type: "3g" });
    assert.deepEqual(env.advance(4500, { stalled: true }), []);
    assert.deepEqual(env.advance(12500), ["256"]);
    assert.deepEqual(env.advance(4500), ["256", "256"]);
});

test("a stalled clip gives up its slot before a healthy clip", t => {
    const env = simulate(t, { cores: 2 });
    env.videos[0].readyState = 1;
    assert.deepEqual(env.advance(4500), ["256"]);
    assert.equal(env.videos[0].src, undefined);
    assert.equal(env.videos[1].paused, false);
});

test("a visibility update during a slow start keeps the same download", t => {
    const env = simulate(t, { type: "3g" });
    env.advance(2200, { stalled: true });
    env.refresh();
    assert.equal(env.videos[0].src, "256");
    assert.deepEqual(env.advance(2300), ["256"]);
});

for (const load of [{ interval: 55 }, { drop: true }]) {
    test("sustained pressure lowers resolution before concurrency " + JSON.stringify(load), t => {
        const env = simulate(t);
        assert.deepEqual(env.advance(6250, load), Array(4).fill("256"));
        assert.ok(env.advance(6200, load).length < 4);
        assert.equal(env.advance(14000).length, 4);
    });
}
