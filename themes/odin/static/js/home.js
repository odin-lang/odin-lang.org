(() => {
    const header = document.querySelector(".home-header");
    const logo = document.querySelector(".hero-logo");
    const waves = document.querySelector(".home-waves");
    const phone = matchMedia("(max-width: 600px)");

    // Keep the menu in place while the large wordmark passes underneath it.
    function updateHeader() {
        header.classList.toggle("scrolled", scrollY > 10);
    }
    updateHeader();
    addEventListener("scroll", updateHeader, { passive: true });
    new IntersectionObserver(([entry]) => {
        header.classList.toggle("show-brand", entry.boundingClientRect.bottom <= 60);
    }, { rootMargin: "-60px 0px 0px" }).observe(logo);

    // Build the curves once per layout. CSS moves the groups as a whole.
    function drawWaves() {
        if (phone.matches) {
            waves.setAttribute("viewBox", "0 0 390 240");
            let lines = "";
            for (let n = 0; n < 21; n++) {
                lines += `<path d="M-40 ${24+n*6} C60 ${16+n*7} 75 ${166+n*3} 228 ${154+n*4} S366 ${18+n*6} 435 ${65+n*6}"/>`;
            }
            waves.innerHTML = `<g><g transform="translate(0 256) scale(1 -1)" stroke-width="1.85">${lines}</g></g>`;
            return;
        }

        waves.setAttribute("viewBox", "0 0 1440 510");
        let paths = `<defs><linearGradient id="wave-fade" gradientUnits="userSpaceOnUse" x1="760" x2="960" y1="0" y2="0">
            <stop stop-color="#43bfff" stop-opacity="0"/><stop offset="1" stop-color="#43bfff"/>
        </linearGradient></defs>`;
        for (const side of [0, 1]) {
            paths += side ? '<g stroke="url(#wave-fade)">' : '<g>';
            for (let j = 0; j < 64; j++) {
                let d = "";
                // Overlap the halves so the ends stay inside the fade during drift.
                for (let x = 0; x <= 815; x += 5) {
                    const y = 218 + j * 3.8 + 63 * Math.sin(x/104 + j*.022 + side*2)
                        + 38 * Math.cos(x/64 - j*.052 + side) + 23 * Math.sin(x/41 + j*.027 + side*4);
                    d += (x ? "L" : "M") + (side ? 1440 - x : x) + " " + y.toFixed(1);
                }
                paths += `<path d="${d}"/>`;
            }
            paths += "</g>";
        }
        waves.innerHTML = paths;
    }
    drawWaves();
    phone.addEventListener("change", drawWaves);
    new IntersectionObserver(([entry]) => {
        waves.classList.toggle("offscreen", !entry.isIntersecting);
    }).observe(waves);
})();
