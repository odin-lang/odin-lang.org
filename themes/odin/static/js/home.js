(() => {
    const header = document.querySelector(".home-header");
    const logo = document.querySelector(".hero-logo");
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
