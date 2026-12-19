import { setupGalleryVideos } from "./gallery-videos.js";

(() => {
    const toggle = document.getElementById("motion-toggle");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const waves = document.querySelector(".home-waves");
    const desktop = matchMedia("(min-width: 992px) and (hover: hover) and (pointer: fine)");
    const speed = .024; // CSS pixels per millisecond
    const lanes = [];
    let scrolling = false, resumeTimer;
    const setVideoPause = setupGalleryVideos(
        busy => waves.classList.toggle("simple", busy),
        () => scrolling,
        () => lanes.some(lane => lane.gliding)
    );
    let paused = reduced.matches;

    let request = 0, previous = 0;
    function frame(now) {
        const elapsed = previous ? now - previous : 0;
        previous = now;
        for (const lane of lanes) if (lane.visible) lane.advance(Math.min(elapsed, 60));
        request = 0;
        update();
    }

    function update() {
        const enabled = !paused && !scrolling && !document.hidden;
        let needsFrame = false;
        for (const lane of lanes) {
            if (lane.needsFrame(enabled && lane.visible)) needsFrame = true;
        }
        if (!needsFrame) {
            cancelAnimationFrame(request);
            request = previous = 0;
        } else if (!request) {
            request = requestAnimationFrame(frame);
        }
    }

    // Pause automatic motion only. Direct dragging, focus and video playback stay live.
    function setScrolling(value) {
        if (scrolling === value) return;
        scrolling = value;
        waves.classList.toggle("scrolling", value);
        update();
    }
    addEventListener("scroll", () => {
        setScrolling(true);
        clearTimeout(resumeTimer);
        resumeTimer = setTimeout(() => setScrolling(false), 160);
    }, { passive: true });

    const laneObserver = new IntersectionObserver(entries => {
        for (const entry of entries) entry.target.lane.visible = entry.isIntersecting;
        update();
    });

    function setup(row) {
        const groups = row.querySelectorAll(".home-showcase-marquee-group");
        let span, offset, down, expanded, ignoredEdge;
        let hovering = false, focused = false, dragging = false, touch = false;
        let steering = 0, velocity = 0, lastX = 0, lastTime = 0;

        const track = row.querySelector(".home-showcase-marquee-track");
        let glide;

        // Hand the current position back to native scrolling before interaction.
        function stopGlide() {
            if (!glide) return;
            offset = (glide.currentTime * speed) % span;
            glide.cancel();
            glide = null;
            row.scrollLeft = offset;
        }

        function startGlide() {
            if (!glide) {
                glide = track.animate([
                    { transform: "translateX(0)" },
                    { transform: `translateX(-${span}px)` },
                ], { duration: span / speed, iterations: Infinity });
                glide.currentTime = offset / speed;
                row.scrollLeft = 0;
            } else if (glide.playState === "paused") {
                glide.play();
            }
        }

        // Measure only on resize. The identical second group makes wrapping seamless.
        function measure() {
            const width = groups[1].offsetLeft - groups[0].offsetLeft;
            if (span === width) return;
            stopGlide();
            span = width;
            // Start in the middle so both directions have room for a drag.
            const step = span / groups[0].childElementCount;
            offset = innerWidth <= 600 ? Math.floor(groups[0].childElementCount / 2) * step - (innerWidth - step) / 2
                : span / 2 + 0.6 * step;
            row.scrollLeft = offset;
            update();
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
            get gliding() { return glide?.playState === "running"; },
            needsFrame(enabled) {
                const held = down != null || focused || expanded;
                const manual = steering || Math.abs(velocity) > .025;
                if (!desktop.matches || !track.animate || held || manual || hovering) {
                    stopGlide();
                    return enabled && !held && (manual || !hovering);
                }
                if (enabled && span) startGlide();
                else if (glide?.playState === "running") glide.pause();
                return false;
            },
            advance(ms) {
                if (down != null || focused || expanded) return;
                if (steering) move(steering * ms * .26);
                else if (Math.abs(velocity) > .025) {
                    move(velocity * ms);
                    velocity *= Math.exp(-ms / 285);
                } else if (!hovering) move(speed * ms);
            }
        };
        lanes.push(row.lane);
        laneObserver.observe(row);

        const lane = row.parentElement;
        lane.onpointerenter = event => {
            hovering = event.pointerType === "mouse";
            update();
        };
        lane.onpointerleave = () => {
            hovering = false;
            update();
        };
        for (const edge of lane.querySelectorAll(".home-showcase-marquee-edge")) {
            edge.onpointerenter = event => {
                if (event.pointerType !== "mouse" || event.buttons || down != null || edge === ignoredEdge) return;
                steering = edge.classList.contains("home-showcase-marquee-edge--left") ? -1 : 1;
                update();
            };
            edge.onpointerleave = () => {
                ignoredEdge = null;
                steering = 0;
                update();
            };
        }
        for (const card of row.querySelectorAll("a")) {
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
        row.addEventListener("focusin", event => {
            focused = event.target.matches(":focus-visible");
            update();
            if (focused) reveal(event.target);
        });
        row.addEventListener("focusout", () => {
            focused = false;
            update();
        });
        row.ondragstart = event => event.preventDefault();
        row.onpointerdown = event => {
            if (!event.isPrimary || event.button !== 0) return;
            touch = event.pointerType !== "mouse";
            dragging = false;
            velocity = 0;
            down = event.pointerId;
            update();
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
        // A short drag can leave the row before it captures the pointer.
        function finish(event) {
            if (down !== event.pointerId) return;
            down = null;
            // Capture can delay the edge's pointerenter until after button-up.
            // Require a fresh hover before steering and discard momentum here.
            ignoredEdge = touch ? null : document.elementFromPoint(event.clientX, event.clientY)
                ?.closest(".home-showcase-marquee-edge");
            if (ignoredEdge || paused || event.type === "pointercancel" || event.timeStamp - lastTime > 60) velocity = 0;
            update();
        }
        addEventListener("pointerup", finish, true);
        addEventListener("pointercancel", finish, true);
        function close() {
            expanded?.classList.remove("expanded");
            expanded?.dispatchEvent(new Event("expandedchange"));
            expanded = null;
            update();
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
                update();
                card.classList.add("expanded");
                card.dispatchEvent(new Event("expandedchange"));
                reveal(card);
            }
        };
    }

    function setPaused(value) {
        paused = value;
        setVideoPause(value);
        document.querySelector(".home-intro").classList.toggle("paused", paused);
        toggle.querySelector("path").setAttribute("d", paused ? "M3 1L15 8 3 15Z" : "M3 2h3v12H3zm7 0h3v12h-3z");
        toggle.querySelector("span").textContent = paused ? "Resume" : "Pause";
        toggle.setAttribute("aria-label", paused ? "Resume animations" : "Pause animations");
        update();
    }
    document.querySelectorAll(".home-showcase-marquee-row").forEach(setup);
    desktop.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", () => setPaused(reduced.matches));
    toggle.hidden = false;
    toggle.onclick = () => setPaused(!paused);
    setPaused(paused);
})();
