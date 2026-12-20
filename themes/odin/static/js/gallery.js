import { setupGalleryVideos } from "./gallery-videos.js";

const gallery = document.querySelector(".gallery");
const controls = gallery.querySelector(".gallery-controls");
const search = controls.querySelector("input");
const count = controls.querySelector("output");
const filter = controls.querySelector("#gallery-filter");
const topics = controls.querySelectorAll(".gallery-topics button");
const order = controls.querySelector("#gallery-order");
const empty = controls.querySelector("#gallery-empty");
const motion = controls.querySelector("#gallery-motion");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const setPaused = setupGalleryVideos();

// Keep the original order for each collection, including filtered-out cards.
const collections = Array.from(gallery.querySelectorAll(".gallery-grid"), grid => {
    const section = grid.closest("section");
    const link = section && controls.querySelector(`a[href="#${section.id}"]`);
    const entries = Array.from(grid.children, card => ({
        card,
        title: card.querySelector(".showcase-spotlight-title").textContent,
        text: card.textContent.toLowerCase(),
        topics: card.dataset.topics?.split(" ") || [],
        tags: Array.from(card.querySelectorAll(".showcase-spotlight-tags span"),
            tag => tag.textContent.toLowerCase()),
    }));
    return { grid, entries, section, link };
});
const total = collections.reduce((sum, group) => sum + group.entries.length, 0);

function updateResults(topic = controls.querySelector('[aria-pressed="true"]')?.textContent) {
    const words = search.value.toLowerCase().trim().split(/\s+/);
    for (const button of topics) button.setAttribute("aria-pressed", button.textContent === topic);
    let matches = 0;
    for (const { entries, section, link } of collections) {
        let visible = 0;
        for (const entry of entries) {
            entry.card.hidden = (topic && topic !== "All" && !entry.topics.includes(topic)) ||
                (filter?.value && !entry.tags.includes(filter.value)) ||
                !words.every(word => entry.text.includes(word));
            if (!entry.card.hidden) visible++;
        }
        if (section) {
            section.hidden = link.hidden = visible === 0;
            link.querySelector("span").textContent = visible;
        }
        matches += visible;
    }
    count.textContent = matches === total ? total : `${matches}/${total}`;
    empty.hidden = matches !== 0;
}

search.addEventListener("input", () => updateResults());
filter?.addEventListener("change", () => updateResults());
for (const button of topics) {
    button.addEventListener("click", () => updateResults(button.textContent));
}
empty.querySelector("button").addEventListener("click", () => {
    search.value = "";
    if (filter) filter.value = "";
    updateResults("All");
    search.focus();
});

function reorder() {
    for (const { grid, entries } of collections) {
        const sorted = entries.slice();
        if (order.value === "random") {
            for (let i = sorted.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
            }
        } else if (order.value !== "original") {
            const direction = order.value === "az" ? 1 : -1;
            sorted.sort((a, b) => direction * a.title.localeCompare(b.title));
        }
        for (const { card } of sorted) grid.append(card);
    }
}
order.addEventListener("change", reorder);
controls.querySelector("#gallery-shuffle").addEventListener("click", () => {
    order.value = "random";
    reorder();
});

// A first tap reveals details. A second tap follows the normal project link.
let expanded = null;
function expand(card) {
    for (const item of [expanded, card]) {
        if (!item) continue;
        item.classList.toggle("expanded", item === card);
        item.dispatchEvent(new Event("expandedchange"));
    }
    expanded = card;
}
let touch = false;
document.addEventListener("pointerdown", event => {
    touch = event.pointerType !== "mouse";
    if (expanded && !expanded.contains(event.target)) expand(null);
});
gallery.addEventListener("click", event => {
    const card = event.target.closest(".showcase-spotlight-card");
    if (card && touch && event.detail && card !== expanded) {
        event.preventDefault();
        expand(card);
    }
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && expanded) expand(null);
});

function showMotionState(paused) {
    motion.textContent = paused ? "▶︎ Play" : "Ⅱ Pause";
    motion.setAttribute("aria-label", paused ? "Play video previews" : "Pause video previews");
    motion.dataset.paused = paused;
}
motion.addEventListener("click", () => {
    const paused = motion.dataset.paused !== "true";
    setPaused(paused);
    showMotionState(paused);
});
reducedMotion.addEventListener("change", () => showMotionState(reducedMotion.matches));
showMotionState(reducedMotion.matches);
updateResults();
controls.hidden = false;
