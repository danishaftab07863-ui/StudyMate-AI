(() => {
    "use strict";

    const EXAM_KEY = "studymate_exams";
    const SETTINGS_KEY = "studymate_advanced_settings";
    const $ = (selector, root = document) => root.querySelector(selector);
    let voiceRecognition = null;

    function read(key, fallback) {
        try {
            const value = JSON.parse(localStorage.getItem(key));
            return value ?? fallback;
        } catch {
            return fallback;
        }
    }

    function write(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function navigate(page) {
        document.querySelectorAll(".page").forEach(item => item.classList.remove("active"));
        document.querySelectorAll(".nav-link[data-page]").forEach(item => {
            item.classList.toggle("active", item.dataset.page === page);
        });

        const target = document.getElementById(page);
        if (target) target.classList.add("active");
        document.getElementById("sidebar")?.classList.remove("open");
        document.getElementById("sidebarOverlay")?.classList.remove("visible");
        document.body.classList.remove("menu-open");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function createNavigation() {
        const nav = document.querySelector(".navigation");
        const content = document.getElementById("pageContent");
        if (!nav || !content) return;

        const links = [
            ["exam", "graduation-cap", "Exam Prep"],
            ["analytics", "chart-no-axes-combined", "Advanced Analytics"],
            ["settings", "settings-2", "Settings"]
        ];

        links.forEach(([page, icon, label]) => {
            if (nav.querySelector(`[data-page="${page}"]`)) return;

            const button = document.createElement("button");
            button.type = "button";
            button.className = "nav-link";
            button.dataset.page = page;
            button.innerHTML = `<i data-lucide="${icon}"></i><span>${label}</span>`;
            nav.appendChild(button);

            button.addEventListener("click", () => {
                navigate(page);
                document.getElementById("pageTitle").textContent = label;
                if (page === "exam") renderExams();
                if (page === "analytics") renderAnalytics();
            });
        });

        content.insertAdjacentHTML("beforeend", `
            <section class="page" id="exam">
                <div class="page-intro">
                    <span class="eyebrow">PERSONALIZED EXAM PLAN</span>
                    <h1>Exam Preparation</h1>
                    <p>Create a countdown, track syllabus progress and generate daily goals.</p>
                </div>
                <div class="panel exam-setup">
                    <form id="examForm" class="exam-form">
                        <label>Exam name<input id="examName" required placeholder="e.g. Final Exam"></label>
                        <label>Exam date<input id="examDate" type="date" required></label>
                        <label>Daily study hours<input id="examHours" type="number" min="1" max="16" value="2" required></label>
                        <label>Subjects<textarea id="examSubjects" rows="3" required placeholder="Mathematics, Physics, Computer Science"></textarea></label>
                        <button class="primary-button" type="submit"><i data-lucide="calendar-plus"></i>Create plan</button>
                    </form>
                </div>
                <div id="examPlan" class="exam-plan"></div>
            </section>

            <section class="page" id="analytics">
                <div class="page-intro">
                    <span class="eyebrow">DEEP PERFORMANCE INSIGHTS</span>
                    <h1>Advanced Analytics</h1>
                    <p>Study patterns, completion trends and subject performance.</p>
                </div>
                <div id="advancedAnalytics" class="advanced-analytics"></div>
            </section>

            <section class="page" id="settings">
                <div class="settings-hero">
                    <div class="settings-hero-copy">
                        <span class="eyebrow">YOUR WORKSPACE</span>
                        <h1>Settings</h1>
                        <p>Personalize StudyMate and manage your study data.</p>
                    </div>
                    <div class="settings-hero-mark" aria-hidden="true">
                        <i data-lucide="sliders-horizontal"></i>
                    </div>
                </div>
                <div class="settings-section">
                    <div class="settings-section-heading">
                        <div><h2>Personalize</h2><p>Make the workspace feel right for you.</p></div>
                    </div>
                    <div class="settings-grid settings-grid-personal">
                        <article class="panel settings-card">
                            <div class="settings-card-heading"><span class="settings-icon"><i data-lucide="palette"></i></span><div><h3>Appearance</h3><p>Choose an accent for your workspace.</p></div></div>
                            <label for="accentSelect">Accent color</label>
                            <select id="accentSelect">
                                <option value="purple">Purple</option><option value="blue">Blue</option>
                                <option value="green">Green</option><option value="orange">Orange</option>
                            </select>
                        </article>
                        <article class="panel settings-card">
                            <div class="settings-card-heading"><span class="settings-icon"><i data-lucide="languages"></i></span><div><h3>Language</h3><p>Choose your preferred interface language.</p></div></div>
                            <label for="languageSelect">Interface language</label>
                            <select id="languageSelect"><option value="en">English</option><option value="hi">Hindi</option></select>
                        </article>
                    </div>
                </div>
                <div class="settings-section">
                    <div class="settings-section-heading">
                        <div><h2>Study tools</h2><p>Quick tools for capturing and reviewing material.</p></div>
                    </div>
                    <div class="settings-grid settings-grid-tools">
                        <article class="panel settings-card">
                            <div class="settings-card-heading"><span class="settings-icon"><i data-lucide="bell"></i></span><div><h3>Reminders</h3><p>Allow browser reminders for study sessions.</p></div></div>
                            <p id="notificationStatus" class="settings-inline-status" aria-live="polite">Checking notification permission…</p>
                            <button id="enableNotifications" type="button" class="secondary-button"><i data-lucide="bell-ring"></i><span>Enable reminders</span></button>
                        </article>
                        <article class="panel settings-card">
                            <div class="settings-card-heading"><span class="settings-icon"><i data-lucide="mic"></i></span><div><h3>Voice notes</h3><p>Dictate directly into the note editor.</p></div></div>
                            <p id="voiceStatus" class="settings-inline-status" aria-live="polite">Ready to dictate</p>
                            <button id="voiceNoteButton" type="button" class="secondary-button" aria-pressed="false"><i data-lucide="mic"></i><span>Start dictation</span></button>
                        </article>
                        <article class="panel settings-card">
                            <div class="settings-card-heading"><span class="settings-icon"><i data-lucide="scan-text"></i></span><div><h3>Image to text</h3><p>Extract notes from a photo or scanned page.</p></div></div>
                            <label class="settings-file-picker" for="ocrImage"><i data-lucide="image-up"></i><span>Choose an image</span></label>
                            <input id="ocrImage" type="file" accept="image/*">
                            <p id="ocrStatus" class="ocr-status" aria-live="polite"></p>
                        </article>
                    </div>
                </div>
                <div class="settings-section">
                    <div class="settings-section-heading">
                        <div><h2>Data & account</h2><p>Back up your work and manage connected services.</p></div>
                    </div>
                    <div class="settings-grid settings-grid-data">
                        <article class="panel settings-card">
                            <div class="settings-card-heading"><span class="settings-icon"><i data-lucide="database"></i></span><div><h3>Your study data</h3><p>Export, import, or share your workspace.</p></div></div>
                            <p class="settings-inline-status">Choose a format to back up your notes or tasks.</p>
                            <div class="settings-actions">
                                <button id="exportData" type="button" class="secondary-button">Export backup</button>
                                <button id="exportMarkdown" type="button" class="secondary-button">Export notes</button>
                                <button id="exportCSV" type="button" class="secondary-button">Export tasks CSV</button>
                                <label class="secondary-button import-label" for="importData">Import backup</label>
                                <input id="importData" type="file" accept="application/json,.json" hidden>
                                <button id="shareWorkspace" type="button" class="secondary-button">Share notes</button>
                            </div>
                        </article>
                        <article class="panel settings-card cloud-card">
                            <div class="settings-card-heading"><span class="settings-icon"><i data-lucide="cloud"></i></span><div><h3>Cloud sync</h3><p>Keep your study data available across devices.</p></div></div>
                            <p class="cloud-status"><span class="cloud-status-dot"></span><span id="cloudStatus">Not signed in</span></p>
                            <div id="cloudFields" class="cloud-fields">
                                <label for="cloudEmail">Email<input id="cloudEmail" type="email" autocomplete="email" placeholder="you@example.com"></label>
                                <label for="cloudPassword">Password<input id="cloudPassword" type="password" autocomplete="current-password" placeholder="At least 8 characters"></label>
                            </div>
                            <div class="settings-actions">
                                <button id="cloudLogin" type="button" class="primary-button">Sign in</button>
                                <button id="cloudRegister" type="button" class="secondary-button">Create account</button>
                                <button id="cloudSync" type="button" class="primary-button" hidden>Sync now</button>
                                <button id="cloudLogout" type="button" class="secondary-button" hidden>Sign out</button>
                            </div>
                        </article>
                        <article class="panel settings-card ai-card">
                            <div class="settings-card-heading"><span class="settings-icon"><i data-lucide="sparkles"></i></span><div><h3>Study assistant</h3><p>Ask a question and get a learning-focused explanation.</p></div></div>
                            <div id="aiChatMessages" class="ai-chat-messages" aria-live="polite"><p class="ai-chat-empty">Your conversation will appear here.</p></div>
                            <form id="aiChatForm" class="ai-chat-form">
                                <input id="aiChatInput" placeholder="Ask a study question..." aria-label="Ask the study assistant" required>
                                <button type="submit" class="primary-button" aria-label="Send message"><i data-lucide="send"></i></button>
                            </form>
                        </article>
                    </div>
                </div>
            </section>
        `);
    }

    function renderExams() {
        const container = $("#examPlan");
        if (!container) return;

        const exams = read(EXAM_KEY, []);
        if (!exams.length) {
            container.innerHTML = `
                <div class="panel exam-empty">
                    <i data-lucide="calendar-days"></i>
                    <h3>No exam plan yet</h3>
                    <p>Create a plan to see your countdown and daily subject schedule.</p>
                </div>`;
        } else {
            container.innerHTML = exams.map((exam, index) => {
                const target = new Date(`${exam.date}T23:59:59`);
                const remaining = Math.max(0, Math.ceil((target - new Date()) / 86400000));
                const progress = exam.subjects.filter(subject => subject.done).length;
                const percent = exam.subjects.length
                    ? Math.round(progress / exam.subjects.length * 100)
                    : 0;

                return `
                    <article class="panel exam-plan-card" data-exam-index="${index}" data-exam-id="${escapeHTML(exam.id || "")}">
                        <div class="exam-plan-heading">
                            <div><span class="eyebrow">${remaining} DAYS LEFT</span><h3>${escapeHTML(exam.name)}</h3></div>
                            <button type="button" class="exam-delete" aria-label="Delete ${escapeHTML(exam.name)}">
                                <i data-lucide="trash-2" aria-hidden="true"></i>
                                <span>Delete</span>
                            </button>
                        </div>
                        <div class="exam-progress"><div style="width:${percent}%"></div></div>
                        <p>${exam.hours} focused hours per day · ${progress} of ${exam.subjects.length} subjects complete</p>
                        <div class="exam-subjects">
                            ${exam.subjects.map((subject, subjectIndex) => `
                                <label>
                                    <input type="checkbox" data-subject-index="${subjectIndex}" ${subject.done ? "checked" : ""}>
                                    <span>${escapeHTML(subject.name)}</span>
                                </label>
                            `).join("")}
                        </div>
                    </article>`;
            }).join("");
        }

        if (window.lucide) window.lucide.createIcons();
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
        })[character]);
    }

    function renderAnalytics() {
        const container = $("#advancedAnalytics");
        if (!container) return;

        const notes = read("studymate_notes", []);
        const tasks = read("studymate_tasks", []);
        const flashcards = read("studymate_flashcards", []);
        const quizHistory = read("studymate_quiz_history", []);
        const pomodoro = read("studymate_pomodoro_v1", { sessions: [] });

        const completedTasks = tasks.filter(task => task.completed).length;
        const masteredCards = flashcards.filter(card => card.mastered).length;
        const averageQuiz = quizHistory.length
            ? Math.round(quizHistory.reduce((sum, item) => sum + (Number(item.percentage) || 0), 0) / quizHistory.length)
            : 0;
        const focusMinutes = (pomodoro.sessions || []).reduce((sum, item) => sum + (Number(item.minutes) || 0), 0);

        container.innerHTML = `
            <div class="analytics-grid">
                ${analyticsCard("notebook-pen", "Notes", notes.length)}
                ${analyticsCard("calendar-check", "Tasks completed", completedTasks)}
                ${analyticsCard("layers", "Cards mastered", masteredCards)}
                ${analyticsCard("brain", "Average quiz", `${averageQuiz}%`)}
                ${analyticsCard("clock", "Focus time", `${focusMinutes} min`)}
                ${analyticsCard("trophy", "Quiz attempts", quizHistory.length)}
            </div>
            <div class="panel analytics-insight">
                <h3>Study insight</h3>
                <p>${buildInsight({ completedTasks, masteredCards, averageQuiz, flashcards: flashcards.length })}</p>
            </div>`;

        if (window.lucide) window.lucide.createIcons();
    }

    function analyticsCard(icon, label, value) {
        return `
            <article class="panel analytics-card">
                <i data-lucide="${icon}"></i>
                <span>${label}</span>
                <strong>${value}</strong>
            </article>`;
    }

    function buildInsight(stats) {
        if (!stats.flashcards) return "Add flashcards and complete quizzes to unlock deeper study insights.";
        if (stats.averageQuiz < 70) return "Quiz accuracy is below 70%. Focus on explanations and review weak subjects.";
        if (stats.completedTasks === 0) return "Create and complete a few planner tasks to improve consistency.";
        return "Your learning activity is healthy. Continue revision and protect your daily streak.";
    }

    function applySettings() {
        const settings = read(SETTINGS_KEY, {
            accent: "purple",
            language: "en"
        });

        document.body.dataset.accent = settings.accent;
        const accentSelect = $("#accentSelect");
        const languageSelect = $("#languageSelect");
        if (accentSelect) accentSelect.value = settings.accent;
        if (languageSelect) languageSelect.value = settings.language;
    }

    function attachEvents() {
        $("#examForm")?.addEventListener("submit", event => {
            event.preventDefault();
            const name = $("#examName").value.trim();
            const date = $("#examDate").value;
            const hours = Number($("#examHours").value);
            const subjects = $("#examSubjects").value
                .split(/,|\n/)
                .map(item => item.trim())
                .filter(Boolean)
                .map(subject => ({ name: subject, done: false }));

            if (!name || !date || !subjects.length) return;

            const exams = read(EXAM_KEY, []);
            exams.unshift({ id: crypto.randomUUID(), name, date, hours, subjects });
            write(EXAM_KEY, exams);
            event.target.reset();
            renderExams();
            window.StudyMateUI?.toast("Exam plan created", "success");
        });

        $("#examPlan")?.addEventListener("change", event => {
            const checkbox = event.target.closest("input[data-subject-index]");
            if (!checkbox) return;
            const card = checkbox.closest("[data-exam-index]");
            const exams = read(EXAM_KEY, []);
            exams[Number(card.dataset.examIndex)].subjects[
                Number(checkbox.dataset.subjectIndex)
            ].done = checkbox.checked;
            write(EXAM_KEY, exams);
            renderExams();
        });

        $("#examPlan")?.addEventListener("click", async event => {
            const button = event.target.closest(".exam-delete");
            if (!button) return;

            const exams = read(EXAM_KEY, []);
            const card = button.closest("[data-exam-index]");
            const index = Number(card?.dataset.examIndex);
            const examId = card?.dataset.examId;
            const exam = examId
                ? exams.find(item => item.id === examId)
                : exams[index];
            if (!exam) return;

            const confirmed = await (window.StudyMateUI?.confirm(
                `Delete "${exam.name}" and its syllabus progress?`,
                "Delete exam"
            ) ?? Promise.resolve(window.confirm(`Delete "${exam.name}" and its syllabus progress?`)));
            if (!confirmed) return;

            const nextExams = exam.id
                ? exams.filter(item => item.id !== exam.id)
                : exams.filter((_, itemIndex) => itemIndex !== index);
            write(EXAM_KEY, nextExams);
            renderExams();
            window.StudyMateUI?.toast("Exam plan deleted");
        });

        $("#accentSelect")?.addEventListener("change", event => {
            const settings = read(SETTINGS_KEY, {});
            settings.accent = event.target.value;
            write(SETTINGS_KEY, settings);
            applySettings();
        });

        $("#languageSelect")?.addEventListener("change", event => {
            const settings = read(SETTINGS_KEY, {});
            settings.language = event.target.value;
            write(SETTINGS_KEY, settings);
            window.StudyMateUI?.toast(
                settings.language === "hi"
                    ? "Hindi preference saved"
                    : "English preference saved",
                "success"
            );
        });

        $("#enableNotifications")?.addEventListener("click", async () => {
            if (!("Notification" in window)) {
                updateNotificationStatus("Notifications are not supported in this browser.", "unsupported");
                window.StudyMateUI?.toast("Notifications are not supported", "error");
                return;
            }

            let permission;
            try {
                permission = await Notification.requestPermission();
            } catch (error) {
                console.error("Notification permission request failed:", error);
                updateNotificationStatus("Could not request notification permission.", "denied");
                return;
            }

            updateNotificationStatus(
                permission === "granted"
                    ? "Reminders are enabled on this browser."
                    : permission === "denied"
                        ? "Blocked. Change this site’s permission in browser settings."
                        : "Permission not granted yet.",
                permission
            );
            window.StudyMateUI?.toast(
                permission === "granted" ? "Notifications enabled" : "Notifications not enabled",
                permission === "granted" ? "success" : "error"
            );
        });

        $("#voiceNoteButton")?.addEventListener("click", () => {
            if (voiceRecognition) {
                voiceRecognition.stop();
            } else {
                startVoiceDictation();
            }
        });

        $("#ocrImage")?.addEventListener("change", event => recognizeImage(event.target.files[0]));

        $("#exportData")?.addEventListener("click", exportData);
        $("#exportMarkdown")?.addEventListener("click", exportMarkdown);
        $("#exportCSV")?.addEventListener("click", exportTasksCSV);
        $("#importData")?.addEventListener("change", event => importData(event.target.files[0]));
        $("#shareWorkspace")?.addEventListener("click", shareWorkspace);
        $("#cloudLogin")?.addEventListener("click", () => cloudAuth("login"));
        $("#cloudRegister")?.addEventListener("click", () => cloudAuth("register"));
        $("#cloudLogout")?.addEventListener("click", cloudLogout);
        $("#cloudSync")?.addEventListener("click", cloudSync);
        $("#aiChatForm")?.addEventListener("submit", sendAIChat);
        updateNotificationStatusFromPermission();
        refreshCloudSession();
    }

    function updateNotificationStatus(message, state) {
        const status = $("#notificationStatus");
        const button = $("#enableNotifications");
        if (status) {
            status.textContent = message;
            status.dataset.state = state;
        }
        if (button && state === "granted") {
            button.disabled = true;
            button.querySelector("span").textContent = "Reminders enabled";
        } else if (button && state === "denied") {
            button.disabled = true;
            button.querySelector("span").textContent = "Blocked in browser";
        } else if (button && state === "unsupported") {
            button.disabled = true;
            button.querySelector("span").textContent = "Not supported";
        } else if (button) {
            button.disabled = false;
            button.querySelector("span").textContent = "Enable reminders";
        }
    }

    function updateNotificationStatusFromPermission() {
        if (!("Notification" in window)) {
            updateNotificationStatus("Notifications are not supported in this browser.", "unsupported");
            return;
        }
        const permission = Notification.permission;
        updateNotificationStatus(
            permission === "granted"
                ? "Reminders are enabled on this browser."
                : permission === "denied"
                    ? "Blocked. Change this site’s permission in browser settings."
                    : "Turn on reminders to get browser notifications.",
            permission
        );
    }

    function apiUrl(path) {
        const isLocalHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
        if (!isLocalHost || window.location.port === "5000") return path;
        return `http://127.0.0.1:5000${path}`;
    }

    async function refreshCloudSession() {
        const status = $("#cloudStatus");
        try {
            const response = await fetch(apiUrl("/api/auth/session"), {
                credentials: "include"
            });

            if (response.ok) {
                const session = await response.json();
                setCloudStatus(`Signed in as ${session.email}`, "connected");
                setCloudAuthUI(true);
            } else {
                setCloudStatus("Not signed in", "disconnected");
                setCloudAuthUI(false);
            }
        } catch {
            setCloudStatus("Cloud server unavailable", "offline");
            setCloudAuthUI(false);
        }
    }

    function setCloudStatus(message, state) {
        const status = $("#cloudStatus");
        if (status) status.textContent = message;
        const badge = status?.closest(".cloud-status");
        if (badge) badge.dataset.state = state;
    }

    function setCloudAuthUI(signedIn) {
        $("#cloudFields").hidden = signedIn;
        $("#cloudLogin").hidden = signedIn;
        $("#cloudRegister").hidden = signedIn;
        $("#cloudSync").hidden = !signedIn;
        $("#cloudLogout").hidden = !signedIn;
    }

    async function cloudAuth(action) {
        const email = $("#cloudEmail").value.trim();
        const password = $("#cloudPassword").value;
        if (!email || password.length < 8) {
            window.StudyMateUI?.toast("Enter a valid email and 8+ character password", "error");
            return;
        }

        try {
            const response = await fetch(apiUrl(`/api/auth/${action}`), {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Authentication failed");

            setCloudStatus(`Signed in as ${result.email}`, "connected");
            setCloudAuthUI(true);
            window.StudyMateUI?.toast(action === "register" ? "Account created" : "Signed in", "success");
        } catch (error) {
            window.StudyMateUI?.toast(error.message, "error");
        }
    }

    async function cloudLogout() {
        try {
            await fetch(apiUrl("/api/auth/logout"), {
                method: "POST",
                credentials: "include"
            });
            setCloudStatus("Not signed in", "disconnected");
            setCloudAuthUI(false);
            window.StudyMateUI?.toast("Signed out");
        } catch {
            window.StudyMateUI?.toast("Could not sign out", "error");
        }
    }

    async function cloudSync() {
        const backup = {};
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith("studymate")) {
                backup[key] = read(key, null);
            }
        });

        try {
            const pullResponse = await fetch(apiUrl("/api/sync"), {
                credentials: "include"
            });
            if (!pullResponse.ok) throw new Error("Could not read cloud data");
            const pulled = await pullResponse.json();

            if (pulled.data && typeof pulled.data === "object" &&
                Object.keys(pulled.data).length) {
                Object.entries(pulled.data).forEach(([key, value]) => {
                    write(key, value);
                });
            }

            const mergedBackup = {};
            Object.keys(localStorage).forEach(key => {
                if (key.startsWith("studymate")) {
                    mergedBackup[key] = read(key, null);
                }
            });

            const response = await fetch(apiUrl("/api/sync"), {
                method: "PUT",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ data: mergedBackup })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Sync failed");
            window.StudyMateUI?.toast("Study data synced", "success");
        } catch (error) {
            window.StudyMateUI?.toast(error.message, "error");
        }
    }

    async function sendAIChat(event) {
        event.preventDefault();
        const input = $("#aiChatInput");
        const message = input.value.trim();
        if (!message) return;

        const chat = $("#aiChatMessages");
        chat.querySelector(".ai-chat-empty")?.remove();
        chat.insertAdjacentHTML("beforeend", `<p class="ai-message ai-user"></p>`);
        chat.lastElementChild.textContent = message;
        input.value = "";

        try {
            const response = await fetch(apiUrl("/api/ai/chat"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    messages: [{ role: "user", content: message }]
                })
            });
            const result = await response.json();
            chat.insertAdjacentHTML("beforeend", `<p class="ai-message ai-assistant"></p>`);
            chat.lastElementChild.textContent = response.ok
                ? result.message
                : result.error || "AI request failed";
        } catch {
            chat.insertAdjacentHTML("beforeend", `<p class="ai-message ai-assistant">AI server unavailable.</p>`);
        }

        chat.scrollTop = chat.scrollHeight;
    }

    function startVoiceDictation() {
        const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Recognition) {
            const status = $("#voiceStatus");
            if (status) status.textContent = "Voice input is not supported in this browser.";
            window.StudyMateUI?.toast("Voice input is not supported in this browser", "error");
            return;
        }

        voiceRecognition = new Recognition();
        voiceRecognition.continuous = true;
        voiceRecognition.interimResults = false;

        voiceRecognition.onstart = () => {
            const button = $("#voiceNoteButton");
            const status = $("#voiceStatus");
            if (button) {
                button.setAttribute("aria-pressed", "true");
                button.querySelector("span").textContent = "Stop dictation";
                button.querySelector("i")?.setAttribute("data-lucide", "square");
            }
            if (status) status.textContent = "Listening… speak clearly, then stop when done.";
            if (window.lucide) window.lucide.createIcons();
        };

        voiceRecognition.onresult = event => {
            navigate("notes");
            const content = document.getElementById("noteContent");
            if (!content) return;
            for (let i = event.resultIndex; i < event.results.length; i++) {
                content.value += `${content.value ? " " : ""}${event.results[i][0].transcript}`;
            }
            content.dispatchEvent(new Event("input", { bubbles: true }));
        };

        voiceRecognition.onerror = event => {
            const status = $("#voiceStatus");
            if (status) {
                status.textContent = event.error === "not-allowed"
                    ? "Microphone access was blocked. Allow it in your browser settings."
                    : "Could not recognize speech. Try again.";
            }
            window.StudyMateUI?.toast("Could not recognize your voice", "error");
        };

        voiceRecognition.onend = () => {
            voiceRecognition = null;
            const button = $("#voiceNoteButton");
            const status = $("#voiceStatus");
            if (button) {
                button.setAttribute("aria-pressed", "false");
                button.querySelector("span").textContent = "Start dictation";
                button.querySelector("i")?.setAttribute("data-lucide", "mic");
            }
            if (status && !status.textContent.startsWith("Microphone access")) {
                status.textContent = "Dictation stopped.";
            }
            if (window.lucide) window.lucide.createIcons();
        };

        try {
            voiceRecognition.start();
        } catch (error) {
            voiceRecognition = null;
            console.error("Could not start voice dictation:", error);
            const status = $("#voiceStatus");
            if (status) status.textContent = "Could not start microphone capture.";
            window.StudyMateUI?.toast("Could not start voice input", "error");
        }
    }

    async function recognizeImage(file) {
        const status = $("#ocrStatus");
        if (!file) return;

        if (!window.Tesseract) {
            await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
        }

        if (!window.Tesseract) {
            status.textContent = "OCR could not be loaded.";
            return;
        }

        status.textContent = "Recognizing text...";
        try {
            const result = await window.Tesseract.recognize(file, "eng");
            status.textContent = result.data.text
                ? `Text extracted: ${result.data.text.slice(0, 180)}`
                : "No readable text found.";

            if (result.data.text) {
                navigate("notes");
                document.getElementById("noteContent").value = result.data.text;
            }
        } catch {
            status.textContent = "OCR failed for this image.";
        }
    }

    function loadScript(src) {
        return new Promise(resolve => {
            const script = document.createElement("script");
            script.src = src;
            script.onload = () => resolve();
            script.onerror = () => resolve();
            document.head.appendChild(script);
        });
    }

    function showSharedNotes() {
        if (!location.hash.startsWith("#shared=")) return;

        try {
            const notes = JSON.parse(decodeURIComponent(location.hash.slice(8)));
            if (!Array.isArray(notes) || !notes.length) return;

            const backdrop = document.createElement("div");
            backdrop.className = "dialog-backdrop";
            backdrop.innerHTML = `
                <div class="dialog">
                    <span class="eyebrow">SHARED WORKSPACE</span>
                    <h3>Notes shared with you</h3>
                    <div class="shared-note-list"></div>
                    <div class="dialog-actions">
                        <button type="button" class="secondary-button" data-share="close">Close</button>
                        <button type="button" class="primary-button" data-share="import">Import notes</button>
                    </div>
                </div>`;
            const list = $(".shared-note-list", backdrop);
            notes.forEach(note => {
                const item = document.createElement("p");
                item.innerHTML = `<strong></strong><br><small></small>`;
                item.querySelector("strong").textContent = note.title;
                item.querySelector("small").textContent = note.content;
                list.appendChild(item);
            });
            document.body.appendChild(backdrop);

            backdrop.querySelector('[data-share="close"]').addEventListener("click", () => backdrop.remove());
            backdrop.querySelector('[data-share="import"]').addEventListener("click", () => {
                const existing = read("studymate_notes", []);
                const imported = notes.map(note => ({
                    id: crypto.randomUUID(),
                    title: note.title,
                    content: note.content,
                    category: "Other",
                    pinned: false,
                    createdAt: new Date().toISOString()
                }));
                write("studymate_notes", [...imported, ...existing]);
                backdrop.remove();
                location.hash = "";
                window.StudyMateUI?.toast("Shared notes imported", "success");
                setTimeout(() => location.reload(), 500);
            });
        } catch {
            // Ignore malformed share links.
        }
    }

    async function shareWorkspace() {
        const notes = read("studymate_notes", []).slice(0, 5).map(note => ({
            title: note.title,
            content: String(note.content || "").slice(0, 300)
        }));
        const shareUrl = `${location.origin}${location.pathname}#shared=${encodeURIComponent(JSON.stringify(notes))}`;

        try {
            if (navigator.share) {
                await navigator.share({
                    title: "StudyMate AI shared notes",
                    text: "View my StudyMate notes",
                    url: shareUrl
                });
            } else {
                await navigator.clipboard.writeText(shareUrl);
                window.StudyMateUI?.toast("Share link copied", "success");
            }
        } catch {
            window.StudyMateUI?.toast("Sharing was cancelled", "error");
        }
    }

    function exportMarkdown() {
        const notes = read("studymate_notes", []);
        const markdown = notes.map(note =>
            `# ${String(note.title || "Untitled")}\n\n${String(note.content || "")}\n`
        ).join("\n---\n\n");
        downloadText(markdown || "# StudyMate Notes\n", "StudyMate-notes.md", "text/markdown");
        window.StudyMateUI?.toast("Markdown exported", "success");
    }

    function exportTasksCSV() {
        const tasks = read("studymate_tasks", []);
        const rows = [["Task", "Date", "Repeat", "Completed"]];
        tasks.forEach(task => rows.push([
            task.title,
            task.date,
            task.repeat || "none",
            task.completed ? "Yes" : "No"
        ]));
        const csv = rows.map(row =>
            row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")
        ).join("\r\n");
        downloadText(csv, "StudyMate-tasks.csv", "text/csv");
        window.StudyMateUI?.toast("Tasks CSV exported", "success");
    }

    function downloadText(text, filename, type) {
        const url = URL.createObjectURL(new Blob([text], { type }));
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
    }

    function exportData() {
        const backup = {};
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith("studymate")) {
                backup[key] = read(key, null);
            }
        });

        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `StudyMate-backup-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(url);
        window.StudyMateUI?.toast("Backup exported", "success");
    }

    async function importData(file) {
        if (!file) return;

        try {
            const backup = JSON.parse(await file.text());
            let count = 0;
            Object.entries(backup).forEach(([key, value]) => {
                if (key.startsWith("studymate")) {
                    write(key, value);
                    count++;
                }
            });
            window.StudyMateUI?.toast(`${count} settings/data items imported`, "success");
            setTimeout(() => location.reload(), 700);
        } catch {
            window.StudyMateUI?.toast("The backup file is invalid", "error");
        }
    }

    function addCalendar() {
        const taskPanel = $("#planner .panel");
        if (!taskPanel) return;
        if ($("#studyCalendar")) return;

        const templates = document.createElement("div");
        templates.className = "study-templates";
        templates.innerHTML = `
            <button type="button" data-template="Revision session">Revision session</button>
            <button type="button" data-template="Exam practice">Exam practice</button>
            <button type="button" data-template="Project work">Project work</button>
            <button type="button" data-template="Daily recap">Daily recap</button>`;
        taskPanel.insertBefore(templates, $("#taskList"));

        templates.addEventListener("click", event => {
            const button = event.target.closest("[data-template]");
            if (!button) return;
            const input = $("#taskInput");
            if (input) {
                input.value = button.dataset.template;
                input.focus();
            }
        });

        const calendar = document.createElement("div");
        calendar.id = "studyCalendar";
        calendar.className = "study-calendar";
        taskPanel.insertBefore(calendar, $("#taskList"));
        renderCalendar();
    }

    function renderCalendar() {
        const calendar = $("#studyCalendar");
        if (!calendar) return;
        const tasks = read("studymate_tasks", []);
        const today = new Date();
        const days = [];

        for (let i = 0; i < 7; i++) {
            const date = new Date(today);
            date.setDate(today.getDate() - today.getDay() + i);
            const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
            days.push({
                key,
                label: date.toLocaleDateString("en", { weekday: "short" }),
                day: date.getDate(),
                count: tasks.filter(task => task.date === key).length
            });
        }

        calendar.innerHTML = days.map(day => `
            <button type="button" class="calendar-day ${day.key === `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}` ? "today" : ""}" data-date="${day.key}">
                <span>${day.label}</span><strong>${day.day}</strong><small>${day.count} task${day.count === 1 ? "" : "s"}</small>
            </button>
        `).join("");

        calendar.addEventListener("click", event => {
            const button = event.target.closest("[data-date]");
            if (!button) return;
            const dateInput = $("#taskDate");
            if (dateInput) dateInput.value = button.dataset.date;
        });
    }

    function showOnboarding() {
        if (localStorage.getItem("studymate_onboarding_done")) return;

        const backdrop = document.createElement("div");
        backdrop.className = "dialog-backdrop onboarding-backdrop";
        backdrop.innerHTML = `
            <div class="dialog onboarding-dialog">
                <span class="eyebrow">WELCOME TO STUDYMATE AI</span>
                <h3>Build a smarter study routine</h3>
                <div class="onboarding-steps">
                    <p><strong>1.</strong> Capture notes and create flashcards.</p>
                    <p><strong>2.</strong> Set daily goals and use Pomodoro.</p>
                    <p><strong>3.</strong> Generate quizzes and track weak subjects.</p>
                </div>
                <button type="button" class="primary-button" id="finishOnboarding">Start learning</button>
            </div>`;
        document.body.appendChild(backdrop);
        $("#finishOnboarding", backdrop).addEventListener("click", () => {
            localStorage.setItem("studymate_onboarding_done", "true");
            backdrop.remove();
        });
    }

    function addFocusMode() {
        const controls = $(".pomodoro-controls");
        if (!controls || $("#focusModeButton")) return;

        const button = document.createElement("button");
        button.type = "button";
        button.id = "focusModeButton";
        button.className = "secondary-button";
        button.innerHTML = '<i data-lucide="maximize"></i>Focus mode';
        controls.appendChild(button);

        button.addEventListener("click", () => {
            const enabled = document.body.classList.toggle("focus-mode");
            button.innerHTML = enabled
                ? '<i data-lucide="minimize"></i>Exit focus'
                : '<i data-lucide="maximize"></i>Focus mode';
            if (window.lucide) window.lucide.createIcons();
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                document.body.classList.remove("focus-mode");
                button.innerHTML = '<i data-lucide="maximize"></i>Focus mode';
                if (window.lucide) window.lucide.createIcons();
            }
        });
    }

    function initialize() {
        createNavigation();
        attachEvents();
        applySettings();
        addCalendar();
        addFocusMode();
        renderExams();
        renderAnalytics();
        showOnboarding();
        showSharedNotes();
        window.addEventListener("storage", () => {
            renderCalendar();
            renderAnalytics();
        });
        if (window.lucide) window.lucide.createIcons();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize);
    } else {
        initialize();
    }
})();
