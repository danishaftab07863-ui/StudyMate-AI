(() => {
    "use strict";

    const ui = {
        toast(message, type = "info") {
            let region = document.getElementById("toastRegion");

            if (!region) {
                region = document.createElement("div");
                region.id = "toastRegion";
                region.className = "toast-region";
                region.setAttribute("aria-live", "polite");
                document.body.appendChild(region);
            }

            const toast = document.createElement("div");
            toast.className = `toast toast-${type}`;
            toast.textContent = message;
            region.appendChild(toast);

            window.setTimeout(() => toast.classList.add("visible"), 10);
            window.setTimeout(() => {
                toast.classList.remove("visible");
                window.setTimeout(() => toast.remove(), 250);
            }, 3500);
        },

        confirm(message, confirmText = "Confirm") {
            return new Promise(resolve => {
                const backdrop = document.createElement("div");
                backdrop.className = "dialog-backdrop";
                backdrop.innerHTML = `
                    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialogTitle">
                        <h3 id="dialogTitle">Please confirm</h3>
                        <p></p>
                        <div class="dialog-actions">
                            <button type="button" class="secondary-button" data-dialog="cancel">Cancel</button>
                            <button type="button" class="primary-button" data-dialog="confirm">${confirmText}</button>
                        </div>
                    </div>
                `;

                backdrop.querySelector("p").textContent = message;
                document.body.appendChild(backdrop);

                const close = value => {
                    backdrop.remove();
                    resolve(value);
                };

                backdrop.querySelector('[data-dialog="cancel"]').addEventListener("click", () => close(false));
                backdrop.querySelector('[data-dialog="confirm"]').addEventListener("click", () => close(true));
                backdrop.addEventListener("click", event => {
                    if (event.target === backdrop) close(false);
                });
                backdrop.querySelector('[data-dialog="confirm"]').focus();
            });
        },

        openSearch() {
            let modal = document.getElementById("globalSearchModal");

            if (!modal) {
                modal = document.createElement("div");
                modal.id = "globalSearchModal";
                modal.className = "dialog-backdrop global-search-backdrop";
                modal.innerHTML = `
                    <div class="global-search-dialog" role="dialog" aria-modal="true" aria-label="Search workspace">
                        <div class="global-search-input-wrap">
                            <i data-lucide="search"></i>
                            <input id="globalSearchInput" type="search" placeholder="Search notes, tasks, flashcards..." autocomplete="off">
                            <kbd>ESC</kbd>
                        </div>
                        <div id="globalSearchResults" class="global-search-results"></div>
                    </div>
                `;
                document.body.appendChild(modal);

                modal.addEventListener("click", event => {
                    if (event.target === modal) modal.remove();
                });

                const input = modal.querySelector("#globalSearchInput");
                input.addEventListener("input", () => ui.renderSearch(input.value));
            }

            if (window.lucide) window.lucide.createIcons();
            modal.querySelector("#globalSearchInput").value = "";
            ui.renderSearch("");
            modal.querySelector("#globalSearchInput").focus();
        },

        renderSearch(query) {
            const modal = document.getElementById("globalSearchModal");
            if (!modal) return;

            const results = modal.querySelector("#globalSearchResults");
            const search = query.trim().toLowerCase();
            const items = [];
            const read = (key, fallback) => {
                try {
                    return JSON.parse(localStorage.getItem(key)) ?? fallback;
                } catch {
                    return fallback;
                }
            };

            (read("studymate_notes", []) || []).forEach(note => {
                items.push({
                    type: "Note",
                    title: note.title,
                    detail: note.content,
                    page: "notes"
                });
            });

            (read("studymate_tasks", []) || []).forEach(task => {
                items.push({
                    type: "Task",
                    title: task.title,
                    detail: task.date,
                    page: "planner"
                });
            });

            (read("studymate_flashcards", []) || []).forEach(card => {
                items.push({
                    type: "Flashcard",
                    title: card.question,
                    detail: card.answer,
                    page: "flashcards"
                });
            });

            const matches = items.filter(item =>
                !search ||
                `${item.type} ${item.title} ${item.detail}`.toLowerCase().includes(search)
            ).slice(0, 12);

            results.replaceChildren();

            if (!matches.length) {
                const empty = document.createElement("p");
                empty.className = "global-search-empty";
                empty.textContent = search ? "No matching study items found." : "Start typing to search your workspace.";
                results.appendChild(empty);
                return;
            }

            matches.forEach(item => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "global-search-result";
                button.innerHTML = `
                    <span class="global-search-type">${item.type}</span>
                    <strong></strong>
                    <small></small>
                `;
                button.querySelector("strong").textContent = item.title;
                button.querySelector("small").textContent = item.detail;
                button.addEventListener("click", () => {
                    modal.remove();
                    const nav = document.querySelector(`[data-page="${item.page}"]`);
                    nav?.click();
                });
                results.appendChild(button);
            });
        }
    };

    window.StudyMateUI = ui;

    document.addEventListener("keydown", event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            ui.openSearch();
        }

        if (event.key === "Escape") {
            document.getElementById("globalSearchModal")?.remove();
        }
    });

    document.addEventListener("DOMContentLoaded", () => {
        document.getElementById("globalSearchButton")
            ?.addEventListener("click", ui.openSearch);

        if ("serviceWorker" in navigator) {
            navigator.serviceWorker.register("sw.js").catch(error => {
                console.error("Service worker registration failed:", error);
            });
        }
    });
})();
