(() => {
    const toggle = document.getElementById("motion-toggle");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const saveData = matchMedia("(prefers-reduced-data: reduce)");
    let paused = reduced.matches;
    const visible = new Map();
    const playing = new Set();
    const lanes = [];
    let level = 0;

    // Retain a paused frame briefly in case the user reverses a drag.
    function stop(video) {
        playing.delete(video);
        video.pause();
        video.release = setTimeout(() => {
            video.parentElement.classList.remove("is-video-ready");
            video.removeAttribute("src");
            video.load();
        }, 3500);
    }

    function start(video, width) {
        const url = video.getAttribute("data-src-" + width) || video.dataset.original;
        if (playing.has(video) && video.getAttribute("src") === url) return;
        clearTimeout(video.release);
        playing.add(video);
        if (video.getAttribute("src") !== url) {
            const time = video.currentTime;
            video.src = url;
            if (time) video.currentTime = time;
            video.sample = null;
        }
        video.play().catch(error => {
            if (error.name !== "AbortError") video.parentElement.classList.remove("is-video-ready");
        });
    }

    // Start with every visible clip. Reduce resolution before dropping edge clips.
    function rank() {
        const candidates = paused || document.hidden ? [] : [...visible.keys()];
        candidates.sort((a, b) => b.priority - a.priority || visible.get(b) - visible.get(a));
        const budget = Math.max(1, candidates.length - Math.max(0, level - 1));
        const wanted = new Set(candidates.slice(0, budget));
        for (const video of playing) if (!wanted.has(video)) stop(video);
        const width = level || saveData.matches || navigator.connection?.saveData ? 256 : 384;
        for (const video of wanted) start(video, width);
    }

    const observer = new IntersectionObserver(entries => {
        for (const {target, intersectionRatio} of entries) {
            if (intersectionRatio > 0) visible.set(target, intersectionRatio);
            else visible.delete(target);
        }
        rank();
    }, {threshold: [0, .01, .25, .5, .75, 1]});

    function watch(video, card) {
        video.priority = false;
        function prioritize() {
            video.priority = card.matches(":hover, :focus, .expanded");
            rank();
        }
        for (const event of ["pointerenter", "pointerleave", "focus", "blur"]) {
            card.addEventListener(event, prioritize);
        }
        video.addEventListener("playing", () => video.parentElement.classList.add("is-video-ready"));
        video.addEventListener("error", () => {
            video.parentElement.classList.remove("is-video-ready");
            // Allow new or unavailable derivatives to fall back to the source clip.
            if (video.hasAttribute("src") && video.getAttribute("src") !== video.dataset.original && playing.has(video)) {
                video.removeAttribute("data-src-384");
                video.removeAttribute("data-src-256");
                start(video, 384);
            }
        });
        observer.observe(video);
    }

    let frames = 0, slow = 0, since = 0, pressure = 0, stable = 0;
    function sample(now, elapsed) {
        if (!since) since = now;
        frames++;
        if (elapsed > 40) slow++;
        if (now - since < 2000) return;
        let total = 0, dropped = 0;
        for (const video of playing) {
            const quality = video.getVideoPlaybackQuality?.();
            const old = video.sample;
            if (quality && old && quality.totalVideoFrames >= old.totalVideoFrames) {
                total += quality.totalVideoFrames - old.totalVideoFrames;
                dropped += quality.droppedVideoFrames - old.droppedVideoFrames;
            }
            video.sample = quality;
        }
        // Require two bad windows to demote and five good ones to recover.
        const bad = slow > frames * .18 || (total > 30 && dropped > total * .08);
        const good = slow < frames * .05 && (total < 30 || dropped < total * .025);
        pressure = bad ? pressure + 1 : 0;
        stable = good ? stable + 1 : 0;
        if (pressure >= 2 && visible.size && level < visible.size) {
            level++;
            pressure = 0;
            rank();
        } else if (stable >= 5 && level) {
            level--;
            stable = 0;
            rank();
        }
        frames = slow = 0;
        since = now;
    }

    let request = 0, previous = 0;
    function frame(now) {
        const elapsed = previous ? now - previous : 0;
        previous = now;
        sample(now, elapsed);
        for (const lane of lanes) if (lane.visible) lane.advance(Math.min(elapsed, 60));
        request = requestAnimationFrame(frame);
    }

    function update() {
        rank();
        if (paused || document.hidden || !lanes.some(lane => lane.visible)) {
            cancelAnimationFrame(request);
            request = previous = since = frames = slow = pressure = stable = 0;
        } else if (!request) {
            request = requestAnimationFrame(frame);
        }
    }

    const laneObserver = new IntersectionObserver(entries => {
        for (const entry of entries) entry.target.lane.visible = entry.isIntersecting;
        update();
    });

    function setup(row) {
        const groups = row.querySelectorAll(".home-showcase-marquee-group");
        const reverse = row.classList.contains("home-showcase-marquee-row--reverse");
        let span, offset, down, expanded;
        let hovering = false, focused = false, dragging = false, touch = false;
        let steering = 0, velocity = 0, lastX = 0, lastTime = 0;

        // Measure only on resize. The identical second group makes wrapping seamless.
        function measure() {
            span = groups[1].offsetLeft - groups[0].offsetLeft;
            // Start in the middle so both directions have room for a drag.
            const step = span / groups[0].childElementCount;
            offset = innerWidth <= 600 ? Math.floor(groups[0].childElementCount / 2) * step - (innerWidth - step) / 2
                : span / 2 + (reverse ? -0.7 : 0.6) * step;
            row.scrollLeft = offset;
        }
        measure();
        new ResizeObserver(measure).observe(groups[0]);
        function move(delta) {
            if (!span) return;
            const old = Math.round(offset);
            offset = (offset + delta + span) % span;
            if (Math.round(offset) !== old) row.scrollLeft = offset;
        }
        row.lane = {
            visible: false,
            advance(ms) {
                if (down != null || focused || expanded) return;
                if (steering) move(steering * ms * .26);
                else if (Math.abs(velocity) > .025) {
                    move(velocity * ms);
                    velocity *= Math.exp(-ms / 285);
                } else if (!hovering) move((reverse ? -.024 : .024) * ms);
            }
        };
        lanes.push(row.lane);
        laneObserver.observe(row);

        for (const edge of row.parentElement.querySelectorAll(".home-showcase-marquee-edge")) {
            edge.onpointerenter = () => steering = edge.classList.contains("home-showcase-marquee-edge--left") ? -1 : 1;
            edge.onpointerleave = () => steering = 0;
        }
        for (const card of row.querySelectorAll("a")) {
            const video = card.querySelector("video");
            if (video) watch(video, card);
            card.addEventListener("pointerenter", event => {
                const margin = innerWidth * .05;
                if (event.pointerType === "mouse" && down == null &&
                    event.clientX > margin && event.clientX < innerWidth - margin) reveal(card);
            });
        }
        function reveal(card) {
            const bounds = card.getBoundingClientRect();
            const margin = Math.min(innerWidth * .045, (innerWidth - bounds.width) / 2);
            const shift = Math.min(0, bounds.left - margin) + Math.max(0, bounds.right - innerWidth + margin);
            row.scrollLeft += shift;
            offset = row.scrollLeft;
        }
        row.onfocusin = event => {
            focused = event.target.matches(":focus-visible");
            if (focused) reveal(event.target);
        };
        row.onfocusout = () => focused = false;
        row.onpointerenter = event => hovering = event.pointerType === "mouse";
        row.onpointerleave = () => hovering = false;
        row.ondragstart = event => event.preventDefault();
        row.onpointerdown = event => {
            if (!event.isPrimary || event.button !== 0) return;
            touch = event.pointerType !== "mouse";
            dragging = false;
            velocity = 0;
            down = event.pointerId;
            lastX = event.clientX;
            lastTime = event.timeStamp;
        };
        row.onpointermove = event => {
            if (down !== event.pointerId) return;
            const delta = lastX - event.clientX;
            if (!dragging && Math.abs(delta) < 8) return;
            dragging = true;
            row.setPointerCapture(down);
            move(delta);
            velocity = Math.max(-2.6, Math.min(2.6, delta / Math.max(8, event.timeStamp - lastTime)));
            lastTime = event.timeStamp;
            lastX = event.clientX;
        };
        row.onpointerup = row.onpointercancel = event => {
            if (down !== event.pointerId) return;
            down = null;
            if (paused || event.timeStamp - lastTime > 60) velocity = 0;
        };
        function close() {
            expanded?.classList.remove("expanded");
            expanded = null;
        }
        document.addEventListener("pointerdown", event => {
            if (!expanded?.contains(event.target)) close();
        });
        row.onkeydown = event => { if (event.key === "Escape") close(); };
        row.onclick = event => {
            if (dragging && event.detail) {
                event.preventDefault();
                dragging = false;
                return;
            }
            const card = event.target.closest("a");
            if (touch && event.detail && card && card !== expanded) {
                event.preventDefault();
                expanded = card;
                card.classList.add("expanded");
                reveal(card);
            }
        };
    }

    function setPaused(value) {
        paused = value;
        document.querySelector(".home-intro").classList.toggle("paused", paused);
        toggle.querySelector("path").setAttribute("d", paused ? "M3 1L15 8 3 15Z" : "M3 2h3v12H3zm7 0h3v12h-3z");
        toggle.querySelector("span").textContent = paused ? "Resume" : "Pause";
        toggle.setAttribute("aria-label", paused ? "Resume animations" : "Pause animations");
        update();
    }
    document.querySelectorAll(".home-showcase-marquee-row").forEach(setup);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", () => setPaused(reduced.matches));
    saveData.addEventListener("change", rank);
    toggle.hidden = false;
    toggle.onclick = () => setPaused(!paused);
    setPaused(paused);
})();
