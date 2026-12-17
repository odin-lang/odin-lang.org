(function () {
    var root = document.getElementById("home-code-example");
    if (!root) return;

    var tabs = Array.prototype.slice.call(root.querySelectorAll(".code-tab"));
    var fileEl = document.getElementById("code-window-file");

    function activate(tab) {
        tabs.forEach(function (t) {
            var on = t === tab;
            t.tabIndex = on ? 0 : -1;
            t.classList.toggle("is-active", on);
            t.setAttribute("aria-selected", on ? "true" : "false");
        });
        root.querySelectorAll(".code-pane").forEach(function (p) {
            p.classList.remove("is-active");
        });
        var pane = document.getElementById(tab.getAttribute("aria-controls"));
        if (pane) pane.classList.add("is-active");
        document.getElementById("example-count").textContent = (tabs.indexOf(tab) + 1) + " of " + tabs.length;
        if (fileEl) fileEl.textContent = tab.getAttribute("data-file") || "";
    }

    activate(tabs[0]);
    tabs.forEach(function (tab, i) {
        tab.addEventListener("click", function () { activate(tab); });
        // Left/right arrow navigation across the tab strip.
        tab.addEventListener("keydown", function (e) {
            var next;
            if (e.key === "ArrowRight") {
                next = tabs[(i + 1) % tabs.length];
            } else if (e.key === "ArrowLeft") {
                next = tabs[(i - 1 + tabs.length) % tabs.length];
            } else if (e.key === "Home") {
                next = tabs[0];
            } else if (e.key === "End") {
                next = tabs[tabs.length - 1];
            }
            if (next) {
                e.preventDefault();
                next.focus();
                activate(next);
            }
        });
    });

    var copyBtn = document.getElementById("code-copy-btn");
    if (copyBtn) {
        var label = copyBtn.querySelector(".code-copy-label");
        copyBtn.addEventListener("click", function () {
            var code = root.querySelector(".code-pane.is-active code");
            if (!code) return;
            function selectCode() {
                window.getSelection().selectAllChildren(code);
                if (label) label.textContent = "Selected";
                setTimeout(function () { if (label) label.textContent = "Copy"; }, 1600);
            }
            if (!navigator.clipboard) return selectCode();
            navigator.clipboard.writeText(code.innerText).then(function () {
                copyBtn.classList.add("is-copied");
                if (label) label.textContent = "Copied!";
                setTimeout(function () {
                    copyBtn.classList.remove("is-copied");
                    if (label) label.textContent = "Copy";
                }, 1600);
            }).catch(selectCode);
        });
    }
})();
