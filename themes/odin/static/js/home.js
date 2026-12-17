(() => {
    const header = document.querySelector(".home-header");
    const logo = document.querySelector(".hero-logo");

    // Match the grid's reading order without moving the playing videos.
    const stacked = matchMedia("(max-width: 991.98px)");
    const examples = document.getElementById("example");
    const projects = document.getElementById("users");
    function orderSections() {
        if ((examples.previousElementSibling === projects) === stacked.matches) return;
        const before = stacked.matches ? projects.nextElementSibling : projects;
        const intro = projects.parentElement;
        if (intro.moveBefore) {
            intro.moveBefore(examples, before);
        } else {
            const focused = document.activeElement;
            intro.insertBefore(examples, before);
            if (examples.contains(focused)) focused.focus({ preventScroll: true });
        }
    }
    orderSections();
    stacked.addEventListener("change", orderSections);

    // Keep the menu in place while the large wordmark passes underneath it.
    function updateHeader() {
        header.classList.toggle("scrolled", scrollY > 10);
    }
    updateHeader();
    addEventListener("scroll", updateHeader, { passive: true });
    new IntersectionObserver(([entry]) => {
        header.classList.toggle("show-brand", entry.boundingClientRect.bottom <= 60);
    }, { rootMargin: "-60px 0px 0px" }).observe(logo);

    new IntersectionObserver(([entry]) => {
        entry.target.classList.toggle("offscreen", !entry.isIntersecting);
    }).observe(document.querySelector(".home-waves"));
})();
