// Run with node --test tests/gallery-videos.test.mjs (Node 22.7+).
import test from "node:test";
import assert from "node:assert/strict";
import { setupGalleryVideos } from "../themes/odin/static/js/gallery-videos.js";

// A controllable media clock lets us test stalls independently of page frame rate.
function simulate(t, {
    type = "4g", cores = 8, memory = 8, saveData = false, reduced = false,
    downlink, marquee = true, wide = false, isScrolling, isGliding, initialCount = 4
} = {}) {
    const connection = Object.assign(new EventTarget(), { effectiveType: type, saveData, downlink });
    const preference = Object.assign(new EventTarget(), { matches: reduced });
    const videos = Array.from({ length: 4 }, (_, i) => Object.assign(new EventTarget(), {
        dataset: { original: "full" + i },
        parentElement: { classList: { add() {}, remove() {} } },
        card: Object.assign(new EventTarget(), { matches() { return this.selected; } }),
        closest() { return this.parentElement.parentElement; },
        hasAttribute(name) { return name === "data-src-256"; },
        getAttribute(name) { return name === "src" ? this.src : name.slice(-3); },
        removeAttribute(name) { delete this[name]; },
        currentTime: 0, readyState: 4, total: 0, dropped: 0,
        getVideoPlaybackQuality() { return { totalVideoFrames: this.total, droppedVideoFrames: this.dropped }; },
        starts: 0,
        play() { this.starts++; this.paused = false; return Promise.resolve(); },
        pause() { this.paused = true; },
        load() {}
    }));
    for (const video of videos) {
        const media = video.parentElement;
        media.parentElement = video.card;
        media.video = video;
        video.card.firstChild = media;
        video.card.querySelector = function () { return this.firstChild.video; };
    }
    let now = 1, notify, frame;
    const globals = {
        document: Object.assign(new EventTarget(), {
            querySelectorAll: () => videos,
            querySelector: selector => marquee && selector === ".home-showcase-marquee" ? {} : null
        }),
        navigator: { connection, deviceMemory: memory, hardwareConcurrency: cores },
        performance: { now: () => now },
        matchMedia: query => query.includes("data") ? preference :
            Object.assign(new EventTarget(), { matches: wide && query.includes("min-width") }),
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
    const renderPressure = [];
    const pause = setupGalleryVideos(busy => renderPressure.push(busy), isScrolling, isGliding);
    const refresh = () => notify(videos.map(target => ({ target, intersectionRatio: 1 })));
    const exit = (bottom = 0) => notify(videos.map(target => ({
        target, intersectionRatio: 0, boundingClientRect: { bottom }
    })));
    notify(videos.slice(0, initialCount).map(target => ({ target, intersectionRatio: 1 })));
    const sources = () => videos.map(v => v.src).filter(Boolean);
    function advance(ms, { interval = 16, stalled = false, drop = false } = {}) {
        const end = now + ms;
        for (; now < end; now += interval) {
            for (const v of videos) {
                if (v.paused || !v.src || stalled) continue;
                v.currentTime += interval / 1000;
                v.total++;
                if ((drop || v.drop) && v.total % 5 === 0) v.dropped++;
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
    return { videos, sources, advance, change, refresh, exit, pause, renderPressure, notify, sampling: () => !!frame };
}

for (const [gliding, supported] of [[true, true], [true, false], [false, true]]) {
    test(`loop playback with glide=${gliding} and moveBefore=${supported}`, t => {
        t.mock.timers.enable({ apis: ["setTimeout"] });
        const env = simulate(t, { initialCount: 1, isGliding: () => gliding });
        const [playing, duplicate, other] = env.videos;
        duplicate.dataset.original = playing.dataset.original;
        if (supported) {
            for (const v of env.videos) {
                v.card.moveBefore = function (media) {
                    media.parentElement = this;
                    this.firstChild = media;
                };
            }
        }
        env.advance(1000);
        // The incoming copy can be reported before the outgoing one.
        env.notify([
            { target: duplicate, intersectionRatio: 1 },
            { target: other, intersectionRatio: 1 },
            { target: playing, intersectionRatio: 0, boundingClientRect: { bottom: 300 } },
        ]);
        const reused = gliding && supported;
        assert.equal(playing.starts, 1);
        assert.equal(playing.paused, !reused);
        assert.equal(duplicate.starts, reused ? 0 : 1);
        assert.equal(other.starts, 1);
        duplicate.card.selected = true;
        duplicate.card.dispatchEvent(new Event("focus"));
        assert.equal(playing.priority, reused);
        assert.equal(duplicate.priority, !reused);
        t.mock.timers.tick(4000);
        assert.equal(env.sources().length, 2);
    });
}

test("smooth desktop motion samples fewer frames but still detects decoder overload", t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const env = simulate(t, { isGliding: () => true });
    env.advance(4050);
    assert.equal(env.sampling(), false);
    env.refresh();
    assert.equal(env.sampling(), false);
    env.advance(1500, { drop: true });
    t.mock.timers.tick(1500);
    assert.equal(env.sampling(), true);
    env.advance(600);
    assert.deepEqual(env.renderPressure, [true]);
    assert.equal(env.sampling(), true);
    assert.ok(env.advance(2100, { drop: true }).includes("256"));
});

test("pausing cancels a pending desktop sample and resuming starts a fresh window", t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const env = simulate(t, { isGliding: () => true });
    env.advance(4050);
    assert.equal(env.sampling(), false);
    env.pause(true);
    t.mock.timers.tick(2000);
    assert.equal(env.sampling(), false);
    env.pause(false);
    assert.equal(env.sampling(), true);
    env.advance(2300);
    assert.ok(!env.renderPressure.includes(true));
});

test("ordinary scrolling keeps continuous feedback even when smooth", t => {
    const env = simulate(t, { isGliding: () => false });
    env.advance(4050);
    assert.equal(env.sampling(), true);
    env.advance(2100, { interval: 55 });
    assert.deepEqual(env.renderPressure, [true]);
});

test("all visible previews start without hover when memory and network hints are missing", t => {
    const env = simulate(t, { type: null, memory: null });
    assert.deepEqual(env.sources(), Array(4).fill("384"));
    assert.ok(env.videos.every(v => v.starts === 1));
});

test("fluctuating 4g estimates don't restart the marquee", t => {
    const env = simulate(t, { downlink: 1.35 });
    assert.deepEqual(env.sources(), Array(4).fill("384"));
    env.change({ downlink: 1.6 });
    env.change({ downlink: 1.4 });
    assert.ok(env.videos.every(v => v.starts === 1));
    assert.deepEqual(env.change({ downlink: 0.55 }), ["256"]);
});

test("full-size galleries still start conservatively without hints", t => {
    const env = simulate(t, { type: null, memory: null, marquee: false });
    assert.deepEqual(env.sources(), ["256", "256"]);
});

test("a quick return to the marquee avoids restarting buffered decoders", t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const env = simulate(t);
    env.exit();
    t.mock.timers.tick(1000);
    env.refresh();
    t.mock.timers.tick(1500);
    assert.ok(env.videos.every(v => !v.paused && v.starts === 1));
    env.exit();
    t.mock.timers.tick(2200);
    assert.ok(env.videos.every(v => v.paused));
    t.mock.timers.tick(3500);
    assert.deepEqual(env.sources(), []);
});

test("wide desktops keep buffered rows warm briefly without extending retention", t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const env = simulate(t, { type: null, memory: null, wide: true });
    env.exit();
    t.mock.timers.tick(5000);
    env.refresh();
    assert.ok(env.videos.every(v => !v.paused && v.starts === 1));
    env.exit();
    t.mock.timers.tick(5700);
    assert.deepEqual(env.sources(), []);
    env.refresh();
    assert.ok(env.videos.every(v => !v.paused && v.starts === 2));
});

test("full-size gallery pages pause immediately on exit", t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const env = simulate(t, { marquee: false });
    env.exit();
    assert.ok(env.videos.every(v => v.paused));
});

test("horizontal exits and unbuffered clips pause immediately", t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const env = simulate(t);
    env.exit(400);
    assert.ok(env.videos.every(v => v.paused));
    env.refresh();
    env.videos[0].readyState = 3;
    env.exit();
    assert.deepEqual(env.videos.map(v => v.paused), [true, false, false, false]);
    env.pause(true);
    assert.ok(env.videos.every(v => v.paused));
    env.pause(false);
    assert.ok(env.videos.every(v => v.paused));
});

test("a slower connection immediately cancels the grace period", t => {
    const env = simulate(t);
    env.exit();
    assert.deepEqual(env.change({ effectiveType: "3g" }), []);
    env.refresh();
    assert.deepEqual(env.sources(), ["256"]);
    env.exit();
    assert.deepEqual(env.sources(), []);
});

test("limited hardware releases offscreen clips immediately", t => {
    const env = simulate(t, { cores: 2, memory: 2 });
    env.exit();
    assert.deepEqual(env.sources(), []);
});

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
        assert.deepEqual(env.advance(23000), Array(4).fill("256"));
        assert.ok(env.videos.every(v => v.starts === 1));
    });
}

test("a fast page with stalled media backs off and later probes for recovery", t => {
    const env = simulate(t, { type: "3g" });
    assert.deepEqual(env.advance(4500, { stalled: true }), []);
    assert.deepEqual(env.renderPressure, []);
    assert.deepEqual(env.advance(12500), ["256"]);
    assert.deepEqual(env.advance(4500), ["256", "256"]);
});

test("ease decorative motion at 30 fps while keeping every video running", t => {
    const env = simulate(t);
    assert.deepEqual(env.advance(6500, { interval: 33 }), Array(4).fill("384"));
    assert.deepEqual(env.renderPressure, [true, true, true]);
});

test("a constrained marquee waits for headroom before adding streams", t => {
    const env = simulate(t, { memory: 2 });
    assert.deepEqual(env.advance(12000, { interval: 33 }), ["256", "256"]);
    assert.equal(env.advance(6300).length, 3);
});

test("vertical scrolling defers additional streams without stopping playback", t => {
    let scrolling = true;
    const env = simulate(t, { memory: 2, isScrolling: () => scrolling });
    assert.deepEqual(env.advance(12500), ["256", "256"]);
    scrolling = false;
    assert.equal(env.advance(6300).length, 4);
    scrolling = true;
    assert.deepEqual(env.advance(12500), Array(4).fill("256"));
    assert.ok(env.videos.every(v => !v.paused && v.starts === 1));
    scrolling = false;
    assert.deepEqual(env.advance(2100), Array(4).fill("256"));
});

test("decoder overload still triggers backoff while scrolling", t => {
    const env = simulate(t, { isScrolling: () => true });
    assert.ok(env.advance(6500, { drop: true }).includes("256"));
});

test("ease decorative motion before cutting playback and wait for smooth recovery", t => {
    const env = simulate(t);
    assert.deepEqual(env.advance(2300, { interval: 55 }), Array(4).fill("384"));
    assert.deepEqual(env.renderPressure, [true]);
    env.advance(4000);
    assert.deepEqual(env.renderPressure, [true]);
    env.advance(2200);
    assert.deepEqual(env.renderPressure, [true, false]);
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

test("a single decoder dropping frames does not restart healthy clips or immediately retry", t => {
    const env = simulate(t);
    env.videos[1].drop = true;
    assert.deepEqual(env.advance(6300), ["384", "256", "384", "384"]);
    env.videos[1].drop = false;
    assert.deepEqual(env.advance(50000), ["384", "256", "384", "384"]);
    assert.deepEqual(env.advance(13000), ["384", "256", "384", "384"]);
    assert.deepEqual(env.videos.map(v => v.starts), [1, 2, 1, 1]);
});

test("a cold start followed by one buffering event keeps the original downloads", t => {
    const env = simulate(t);
    for (const video of env.videos) video.dispatchEvent(new Event("waiting"));
    env.advance(1100, { stalled: true });
    for (const video of env.videos) video.dispatchEvent(new Event("playing"));
    env.advance(1000);
    for (const video of env.videos) video.dispatchEvent(new Event("waiting"));
    env.advance(1100, { stalled: true });
    for (const video of env.videos) video.dispatchEvent(new Event("playing"));
    assert.deepEqual(env.advance(3200), Array(4).fill("384"));
    assert.ok(env.videos.every(v => v.starts === 1));
});

test("a slow first frame has bounded grace before falling back", t => {
    const env = simulate(t);
    assert.deepEqual(env.advance(9200, { stalled: true }), Array(4).fill("384"));
    assert.deepEqual(env.advance(3500, { stalled: true }), Array(4).fill("256"));
});

test("buffering on different cards does not downgrade the row", t => {
    const env = simulate(t);
    env.advance(2200);
    for (const video of env.videos) {
        video.dispatchEvent(new Event("waiting"));
        env.advance(700);
        video.dispatchEvent(new Event("playing"));
        env.advance(1300);
    }
    assert.ok(env.videos.every(v => v.starts === 1));
});

test("headroom improves new admissions without replacing active previews", t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const env = simulate(t, { cores: 2 });
    env.advance(20000);
    assert.deepEqual(env.sources(), Array(4).fill("256"));
    env.exit(-1);
    t.mock.timers.tick(4000);
    env.refresh();
    assert.deepEqual(env.sources(), Array(4).fill("384"));
});

test("expanded gallery cards get the first slot and quality upgrade", t => {
    const env = simulate(t, { cores: 2, marquee: false });
    const card = env.videos[3].card;
    card.selected = true;
    card.dispatchEvent(new Event("expandedchange"));
    assert.equal(env.videos[3].src, "256");
    assert.deepEqual(env.advance(19000), ["256", "256", "256", "384"]);
});

for (const load of [{ interval: 55 }, { drop: true }]) {
    test("sustained pressure lowers resolution before concurrency " + JSON.stringify(load), t => {
        const env = simulate(t);
        const first = env.advance(6250, load);
        assert.equal(first.length, 4);
        assert.ok(first.includes("256"));
        assert.ok(env.advance(11000, load).length < 4);
        assert.equal(env.advance(14000).length, 4);
    });
}
