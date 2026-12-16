// The marquee and both galleries share one playback budget per page.
// No video URL is attached to a media element until it wins a slot.
export function setupGalleryVideos() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const reducedData = matchMedia("(prefers-reduced-data: reduce)");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const visible = new Map();
    const active = new Set();
    const retained = new Set();
    let paused = reducedMotion.matches;
    let blocked, compact, limit, initialLimit;
    let request = 0, previous = 0, since = 0, frames = 0, slow = 0;
    let pressure = 0, stable = 0, retryAt = 0;

    function configure() {
        const type = connection?.effectiveType;
        const postersOnly = navigator.onLine === false || reducedData.matches || connection?.saveData ||
            type === "slow-2g" || type === "2g";

        // These are starting points, not permanent caps. Some browsers omit the hints.
        const capable = navigator.hardwareConcurrency >= 4 && navigator.deviceMemory >= 4 && type === "4g";
        const startLimit = connectionIsSlow() ? 1 : capable ? Infinity : 2;
        // Browsers also send change events for small RTT and bandwidth fluctuations.
        if (blocked === postersOnly && initialLimit === startLimit) return;
        blocked = postersOnly;
        compact = startLimit !== Infinity;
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
        active.delete(video);
        video.pause();
        if (immediately) return release(video);
        // Preserve the frame for short drags, but never retain a stalled download.
        retained.add(video);
        video.releaseTimer = setTimeout(() => release(video), 3500);
    }

    function source(video) {
        const small = video.getAttribute("data-src-256");
        if (compact && small) return small;
        return video.getAttribute("data-src-384") || video.dataset.original;
    }

    function start(video) {
        const url = source(video);
        if (active.has(video) && video.getAttribute("src") === url) return;
        clearTimeout(video.releaseTimer);
        retained.delete(video);
        active.add(video);
        if (video.getAttribute("src") !== url) {
            const time = video.currentTime;
            video.src = url;
            if (time) video.currentTime = time;
        }
        video.progressAt = performance.now();
        video.stalled = false;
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

    function rank() {
        const idle = blocked || paused || document.hidden || !visible.size;
        const candidates = idle ? [] : [...visible.keys()].filter(video => !video.denied);
        // A stalled clip should yield its slot before a healthy one.
        candidates.sort((a, b) => b.priority - a.priority || a.stalled - b.stalled || visible.get(b) - visible.get(a)
            || active.has(b) - active.has(a));
        const wanted = new Set(candidates.slice(0, limit));
        if (blocked || document.hidden || compact) retained.forEach(release);
        for (const video of active) {
            if (!wanted.has(video)) stop(video, blocked || document.hidden || compact || video.readyState < 3);
        }
        for (const video of wanted) start(video);

        if (!candidates.length) {
            cancelAnimationFrame(request);
            request = 0;
            resetWindow();
        } else if (!request) {
            request = requestAnimationFrame(sample);
        }
    }

    function resetWindow() {
        previous = since = frames = slow = pressure = stable = 0;
        for (const video of active) video.sample = null;
    }

    // A smooth page can still have no usable video. Check media progress as
    // well as decoder statistics, including browsers without frame counters.
    function sample(now) {
        request = requestAnimationFrame(sample);
        if (!since) since = now;
        if (previous && now - previous > 40) slow++;
        previous = now;
        frames++;
        if (now - since < 2000) return;

        const troubled = [];
        let total = 0, dropped = 0, moving = 0;
        for (const video of active) {
            const quality = video.getVideoPlaybackQuality?.();
            const old = video.sample;
            if (quality && old && quality.totalVideoFrames >= old.totalVideoFrames) {
                total += quality.totalVideoFrames - old.totalVideoFrames;
                dropped += quality.droppedVideoFrames - old.droppedVideoFrames;
            }
            video.sample = quality;
            if (!video.paused && video.readyState >= 3 && video.currentTime !== video.lastTime) {
                video.progressAt = now;
                moving++;
                if (video.bufferedLate) troubled.push(video);
            } else if (now - video.progressAt >= 2000) {
                troubled.push(video);
                video.parentElement.classList.remove("is-video-ready");
            }
            video.bufferedLate = false;
            video.lastTime = video.currentTime;
        }

        const stalled = troubled.length;
        const bad = slow > frames * .18 || (total >= 30 && dropped > total * .08) || stalled > 0;
        const good = slow < frames * .05 && (!total || dropped < total * .025);
        pressure = bad ? pressure + 1 : 0;
        stable = good && moving && !stalled ? stable + 1 : 0;
        frames = slow = 0;
        since = now;

        if (!limit) {
            // Periodically try one small clip after overload, even without a network event.
            if (now >= retryAt && good) {
                limit = 1;
                rank();
            }
        } else if (pressure >= 2) {
            // Lower the cost per clip before reducing concurrency.
            if (!compact) compact = true;
            else if (stalled && moving) {
                // Keep a slow download in place until we actually need its slot.
                for (const video of troubled) video.stalled = true;
                limit = Math.max(1, active.size - stalled);
            }
            else limit = Math.floor(active.size * .75);
            if (!limit) retryAt = now + 12000;
            resetWindow();
            rank();
        } else if (stable >= 2 && active.size >= limit && visible.size > limit) {
            // Prefer another moving card over higher resolution.
            limit++;
            stable = 0;
            rank();
        } else if (stable >= 5 && compact && !connectionIsSlow()) {
            compact = false;
            resetWindow();
            rank();
        }
    }

    function connectionIsSlow() {
        return connection?.effectiveType === "3g" || (connection?.downlink > 0 && connection.downlink < 1.5);
    }

    const observer = new IntersectionObserver(entries => {
        for (const { target, intersectionRatio } of entries) {
            if (intersectionRatio > 0) visible.set(target, intersectionRatio);
            else {
                target.stalled = false;
                visible.delete(target);
            }
        }
        rank();
    }, { threshold: [0, .01, .25, .5, .75, 1] });

    for (const video of document.querySelectorAll("[data-gallery-video]")) {
        const card = video.closest("a");
        video.priority = false;
        video.stalled = false;
        function prioritize() {
            video.priority = card.matches(":hover, :focus, .expanded");
            rank();
        }
        for (const event of ["pointerenter", "pointerleave", "focus", "blur"]) {
            card.addEventListener(event, prioritize);
        }
        video.addEventListener("waiting", () => {
            video.waitingSince = performance.now();
        });
        video.addEventListener("playing", () => {
            if (!active.has(video)) return;
            if (video.waitingSince !== undefined && performance.now() - video.waitingSince > 500) {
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
