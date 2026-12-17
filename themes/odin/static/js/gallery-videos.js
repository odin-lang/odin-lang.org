// The marquee and both galleries share one playback budget per page.
// No video URL is attached to a media element until it wins a slot.
export function setupGalleryVideos(onRenderPressure, isScrolling = () => false, isGliding = () => false) {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const reducedData = matchMedia("(prefers-reduced-data: reduce)");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const marquee = !!document.querySelector(".home-showcase-marquee");
    const visible = new Map();
    const active = new Set();
    const retained = new Set();
    // The marquee contains two copies of each clip. Remember costly upgrades across both.
    const retryQuality = new Map();
    let paused = reducedMotion.matches;
    let blocked, compact, limit, initialLimit;
    let request = 0, previous = 0, since = 0, frames = 0, slow = 0;
    let pressure = 0, stable = 0, retryAt = 0, upgradeAt = 0;
    let smoothWindows = 0, wake = 0, frameStart = 0;

    function configure() {
        const type = connection?.effectiveType;
        const postersOnly = navigator.onLine === false || reducedData.matches || connection?.saveData ||
            type === "slow-2g" || type === "2g";

        // The marquee has downscaled previews. Don't make browsers without
        // memory or network hints wait for a hover to start each visible clip.
        // Keep the more conservative defaults for the full-size galleries.
        const memory = navigator.deviceMemory;
        const capable = navigator.hardwareConcurrency >= 4 &&
            (memory >= 4 || (marquee && memory == null)) &&
            (type === "4g" || (marquee && !type));
        const startLimit = connectionIsSlow() ? 1 : capable ? Infinity : 2;
        // Browsers also send change events for small RTT and bandwidth fluctuations.
        if (blocked === postersOnly && initialLimit === startLimit) return;
        blocked = postersOnly;
        compact = startLimit !== Infinity;
        if (compact) for (const video of active) video.compact = true;
        initialLimit = limit = startLimit;
        retryAt = 0;
        resetWindow();
        rank();
    }

    function release(video) {
        clearTimeout(video.releaseTimer);
        retained.delete(video);
        video.parentElement.classList.remove("is-video-ready");
        video.removeAttribute("src");
        video.load();
    }

    function stop(video, immediately) {
        clearTimeout(video.exitTimer);
        video.exitTimer = null;
        active.delete(video);
        video.pause();
        if (immediately) return release(video);
        // Preserve the frame for short drags, but never retain a stalled download.
        retained.add(video);
        video.releaseTimer = setTimeout(() => release(video), 3500);
    }

    function source(video) {
        const small = video.getAttribute("data-src-256");
        if (video.compact && small) return small;
        return video.getAttribute("data-src-384") || video.dataset.original;
    }

    function start(video) {
        if (!active.has(video) && !retained.has(video)) {
            video.compact = compact || retryQuality.get(video.dataset.original) > performance.now();
        }
        const url = source(video);
        if (active.has(video) && video.getAttribute("src") === url) return;
        clearTimeout(video.releaseTimer);
        retained.delete(video);
        active.add(video);
        if (video.getAttribute("src") !== url) {
            const time = video.currentTime;
            video.parentElement.classList.remove("is-video-ready");
            video.src = url;
            if (time) video.currentTime = time;
        }
        video.progressAt = performance.now();
        video.starting = marquee;
        video.stalled = false;
        video.struggling = false;
        video.lastTime = video.currentTime;
        video.bufferedLate = false;
        video.waitingSince = undefined;
        video.sample = null;
        video.play().catch(error => {
            if (error.name === "AbortError" || !active.has(video) || video.getAttribute("src") !== url) return;
            // A rejected autoplay must not count as successful playback.
            if (error.name === "NotAllowedError") {
                stop(video, true);
                video.denied = true;
                rank();
            }
        });
    }

    function byPriority(a, b) {
        return b.priority - a.priority || a.stalled - b.stalled || visible.get(b) - visible.get(a)
            || active.has(b) - active.has(a);
    }

    function rank() {
        const idle = blocked || paused || document.hidden || !visible.size;
        const candidates = idle ? [] : [...visible.keys()].filter(video => !video.denied);
        // A stalled clip should yield its slot before a healthy one.
        candidates.sort(byPriority);
        const wanted = new Set(candidates.slice(0, limit));
        if (blocked || document.hidden || compact) retained.forEach(release);
        for (const video of active) {
            if (wanted.has(video)) continue;
            if (video.exitTimer && !blocked && !paused && !document.hidden && !compact && limit === Infinity) continue;
            stop(video, blocked || document.hidden || compact || video.readyState < 3);
        }
        for (const video of wanted) start(video);

        if (!candidates.length) {
            cancelAnimationFrame(request);
            clearTimeout(wake);
            request = wake = 0;
            resetWindow();
        } else if (!request && !wake) {
            request = requestAnimationFrame(sample);
        }
    }

    function resetWindow() {
        previous = since = frames = slow = pressure = stable = 0;
        for (const video of active) {
            video.sample = null;
            video.struggling = false;
        }
    }

    // A smooth page can still have no usable video. Check media progress as
    // well as decoder statistics, including browsers without frame counters.
    function sample(now) {
        request = requestAnimationFrame(sample);
        if (!since) since = now;
        if (!frames) frameStart = previous || now;
        if (previous && now - previous > 40) slow++;
        previous = now;
        frames++;
        if (now - since < 2000) return;

        const troubled = [];
        const struggling = [];
        let total = 0, dropped = 0, moving = 0;
        for (const video of active) {
            const quality = video.getVideoPlaybackQuality?.();
            const old = video.sample;
            let dropping = false;
            if (quality && old && quality.totalVideoFrames >= old.totalVideoFrames) {
                const count = quality.totalVideoFrames - old.totalVideoFrames;
                const lost = quality.droppedVideoFrames - old.droppedVideoFrames;
                total += count;
                dropped += lost;
                dropping = count >= 20 && lost > count * .08;
            }
            video.sample = quality;
            // Allow for queued downloads on wide screens before requesting
            // a second resolution. Once playing, use the regular stall check.
            const stallMs = video.starting && !video.compact ? 10000 : 2000;
            if (!video.paused && video.readyState >= 3 && video.currentTime !== video.lastTime) {
                video.starting = false;
                video.progressAt = now;
                moving++;
                if (video.bufferedLate) troubled.push(video);
            } else if (now - video.progressAt >= stallMs) {
                troubled.push(video);
                video.parentElement.classList.remove("is-video-ready");
            }
            video.bufferedLate = false;
            video.lastTime = video.currentTime;
            const problem = dropping || troubled.includes(video);
            if (problem && video.struggling) struggling.push(video);
            video.struggling = problem;
        }

        const stalled = troubled.length;
        const overloaded = slow > frames * .18 || (total >= 30 && dropped > total * .08);
        // Network stalls belong to individual clips. Two different slow
        // downloads should never cause healthy previews to be reloaded.
        const bad = overloaded || (!marquee && stalled > 0);
        const frameMs = (now - frameStart) / frames;
        const good = slow < frames * .05 && (!total || dropped < total * .025);
        // Back off decorative effects before cutting video quality. Network
        // stalls alone don't indicate that rendering is expensive.
        smoothWindows = good && frameMs < 22 ? smoothWindows + 1 : 0;
        if (overloaded || frameMs > 25 || slow > frames * .05) onRenderPressure?.(true);
        else if (smoothWindows === 3) onRenderPressure?.(false);
        pressure = bad ? pressure + 1 : 0;
        // Smooth 30 Hz playback can keep its streams, but has little headroom
        // for additional decoders or a quality switch on the homepage.
        const headroom = good && (!marquee || frameMs < 25);
        stable = headroom && moving && !stalled ? stable + 1 : 0;
        frames = slow = 0;
        since = now;

        // During smooth desktop autoplay, sample page cadence for the last
        // half second. Decoder and stall checks still cover the full two seconds.
        if (stable >= 2 && smoothWindows >= 2 && moving === active.size && isGliding()) {
            cancelAnimationFrame(request);
            request = previous = 0;
            wake = setTimeout(() => {
                wake = 0;
                request = requestAnimationFrame(sample);
            }, 1500);
        }

        // Keep responding to stalls and dropped frames while scrolling, but
        // defer optional source changes and decoder starts until it settles.
        if (!limit) {
            // Periodically try one small clip after overload, even without a network event.
            if (now >= retryAt && good && !isScrolling()) {
                limit = 1;
                rank();
            }
        } else if (pressure >= 2 || struggling.length) {
            // Only change the affected sources. For general page jank, start
            // with the least visible half and protect the user's selection.
            const affected = struggling.length ? struggling : [...active].sort(byPriority).reverse();
            const large = affected.filter(v => !v.compact && v.hasAttribute("data-src-256"));
            if (!struggling.length) large.length = Math.ceil(large.length / 2);
            if (large.length) {
                for (const video of large) {
                    video.compact = true;
                    retryQuality.set(video.dataset.original, now + 60000);
                }
            } else if (struggling.length && struggling.length < active.size) {
                // Keep a slow download in place until we actually need its slot.
                for (const video of struggling) video.stalled = true;
                limit = active.size - struggling.length;
            } else limit = Math.floor(active.size * .75);
            if (!struggling.length || struggling.length === active.size || !large.length) compact = true;
            upgradeAt = now + 10000;
            if (!limit) retryAt = now + 12000;
            resetWindow();
            rank();
        } else if (isScrolling()) {
            return;
        } else if (stable >= 2 && active.size >= limit && visible.size > limit) {
            // Prefer another moving card over higher resolution.
            limit++;
            stable = 0;
            rank();
        } else if (stable >= 5 && now >= upgradeAt && !connectionIsSlow() && moving === active.size) {
            // Use headroom for incoming cards. Replacing a playing preview
            // downloads the same clip twice and flashes its poster.
            if (marquee) {
                compact = false;
                return;
            }
            // Upgrade one stream at a time, after filling available slots.
            const next = [...active].sort(byPriority).find(v => v.compact &&
                v.hasAttribute("data-src-256") && !(retryQuality.get(v.dataset.original) > now));
            if (next) {
                next.compact = false;
                upgradeAt = now + 4000;
                start(next);
            } else if ([...active].every(v => !v.compact)) compact = false;
        }
    }

    function connectionIsSlow() {
        // A 4g estimate can fluctuate around 1.5 Mbps even on a fast link.
        // Avoid repeatedly tearing down the entire marquee as it crosses that mark.
        const threshold = marquee && connection?.effectiveType === "4g" ? 1 : 1.5;
        return connection?.effectiveType === "3g" || (connection?.downlink > 0 && connection.downlink < threshold);
    }

    // The track wraps from the duplicate cards to the originals. Exchange
    // matching media wrappers so the playing video and its poster stay intact.
    function reusePreviews(entries) {
        for (const { target, intersectionRatio } of entries) {
            if (!intersectionRatio || active.has(target)) continue;
            const incoming = target.parentElement;
            const card = incoming.parentElement;
            if (!card.moveBefore) continue;
            for (const playing of active) {
                if (visible.has(playing) || playing.exitTimer || playing.dataset.original !== target.dataset.original) continue;
                const outgoing = playing.parentElement;
                outgoing.parentElement.moveBefore(incoming, outgoing);
                card.moveBefore(outgoing, card.firstChild);
                playing.priority = target.priority;
                target.priority = false;
                visible.delete(target);
                visible.set(playing, intersectionRatio);
                break;
            }
        }
    }

    const observer = new IntersectionObserver(entries => {
        for (const { target, intersectionRatio, boundingClientRect } of entries) {
            clearTimeout(target.exitTimer);
            target.exitTimer = null;
            if (intersectionRatio > 0) visible.set(target, intersectionRatio);
            else {
                target.stalled = false;
                visible.delete(target);
                // A quick scroll back would restart a whole row of decoders at once.
                // Only bridge vertical exits of buffered marquee clips on fast devices.
                if (boundingClientRect.bottom <= 0 && active.has(target) && target.readyState === 4 &&
                    !compact && limit === Infinity && navigator.hardwareConcurrency >= 8 &&
                    (navigator.deviceMemory == null || navigator.deviceMemory >= 8) && marquee) {
                    // Wide desktops can have a dozen decoders to restart. Use
                    // more of the existing retention window for live playback.
                    const wide = matchMedia("(min-width: 1920px)").matches;
                    target.exitTimer = setTimeout(() => stop(target, wide), wide ? 5500 : 2200);
                }
            }
        }
        if (marquee && isGliding()) reusePreviews(entries);
        rank();
    }, { threshold: [0, .01, .25, .5, .75, 1] });

    for (const video of document.querySelectorAll("[data-gallery-video]")) {
        const card = video.closest("a");
        video.priority = false;
        video.stalled = false;
        function prioritize() {
            // A wrap may have moved a different video into this card.
            const preview = card.querySelector("[data-gallery-video]");
            preview.priority = card.matches(":hover, :focus, .expanded");
            rank();
        }
        for (const event of ["pointerenter", "pointerleave", "focus", "blur", "expandedchange"]) {
            card.addEventListener(event, prioritize);
        }
        video.addEventListener("waiting", () => {
            video.waitingSince = performance.now();
        });
        video.addEventListener("playing", () => {
            if (!active.has(video)) return;
            if (video.starting) {
                video.starting = false;
                video.progressAt = performance.now();
                video.struggling = false;
            } else if (video.waitingSince !== undefined && performance.now() - video.waitingSince > 500) {
                video.bufferedLate = true;
            }
            video.waitingSince = undefined;
            video.parentElement.classList.add("is-video-ready");
        });
        video.addEventListener("error", () => {
            if (!active.has(video) || !video.error) return;
            const failed = video.getAttribute("src");
            if (failed === video.dataset.original) video.denied = true;
            else {
                for (const width of [384, 256]) {
                    if (video.getAttribute("data-src-" + width) === failed) video.removeAttribute("data-src-" + width);
                }
            }
            stop(video, true);
            rank();
        });
        observer.observe(video);
    }

    function setPaused(value) {
        paused = value;
        if (!paused) for (const video of visible.keys()) video.denied = false;
        rank();
    }

    document.addEventListener("visibilitychange", rank);
    connection?.addEventListener?.("change", configure);
    addEventListener("online", configure);
    addEventListener("offline", configure);
    reducedData.addEventListener("change", configure);
    reducedMotion.addEventListener("change", () => setPaused(reducedMotion.matches));
    configure();
    return setPaused;
}
