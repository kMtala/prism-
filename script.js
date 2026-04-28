const STORAGE_KEY = "prismrResults";
const ADMIN_SESSION_KEY = "prismrAdminLoggedIn";
const TRIAL_DURATION_SECONDS = 15;
const ADMIN_EMAIL = "prism_admin";
const ADMIN_PASSWORD = "admin_prism";

const GOOGLE_SHEET_URL = "https://script.google.com/macros/s/AKfycbziPq-HSLiZHTruJYavfINPjs2rW4fdjKIy-MVtA7fVkXO5kZ4vEOkpk047ZMYJ7VkSnQ/exec"; 

const setOrder = ["normal", "moderate", "high"];
const setLabels = {
    normal: "Normal Distortion",
    moderate: "Moderate Distortion",
    high: "High Distortion"
};
const answerLabels = {
    risky: "Risky",
    not_risky: "Not Risky",
    no_response: "No Response"
};

// Update this answer key if your risky/not risky labels differ by scenario number.
const scenarioAnswerKey = {
    1: "risky",
    2: "not_risky",
    3: "risky",
    4: "not_risky",
    5: "risky",
    6: "not_risky",
    7: "risky",
    8: "not_risky",
    9: "risky",
    10: "not_risky"
};

const videoGroups = {
    normal: ["Nom1.mp4", "Nom2.mp4", "Nom3.mp4", "Nom4.mp4", "Nom5.mp4"],
    moderate: ["mod1.mp4", "mod2.mp4", "Mod3.mp4", "Mod4.mp4", "Mod5.mp4"],
    high: ["High1.mp4", "High2.mp4", "High3.mp4", "High4.mp4", "High5.mp4"]
};

const leftVideo = document.getElementById("leftVideo");
const rightVideo = document.getElementById("rightVideo");
const setLabel = document.getElementById("setLabel");
const trialProgress = document.getElementById("trialProgress");
const timerText = document.getElementById("timerText");
const responseHint = document.getElementById("responseHint");
const endMessage = document.getElementById("endMessage");
const formMessage = document.getElementById("formMessage");
const respondentNameInput = document.getElementById("respondentName");
const respondentSectionInput = document.getElementById("respondentSection");
const setBreakTitle = document.getElementById("setBreakTitle");
const setBreakText = document.getElementById("setBreakText");
const continueSetBtn = document.getElementById("continueSetBtn");
const adminEmailInput = document.getElementById("adminEmail");
const adminPasswordInput = document.getElementById("adminPassword");
const adminLoginMessage = document.getElementById("adminLoginMessage");
const adminSessionsBody = document.getElementById("adminSessionsBody");
const adminResponsesBody = document.getElementById("adminResponsesBody");
const adminSetSummaryBody = document.getElementById("adminSetSummaryBody");
const adminEmptyState = document.getElementById("adminEmptyState");
const selectedRespondentTitle = document.getElementById("selectedRespondentTitle");
const totalRespondents = document.getElementById("totalRespondents");
const averageAccuracy = document.getElementById("averageAccuracy");
const averageRt = document.getElementById("averageRt");

const responseButtons = [
    document.getElementById("riskyBtn"),
    document.getElementById("notRiskyBtn")
];

const trialProgressBar = document.getElementById("trialProgressBar");

let currentRespondent = null;
let setTrials = {};
let currentSetIndex = 0;
let currentTrialInSet = 0;
let responses = [];
let startTime = 0;
let trialTimeoutId = null;
let countdownIntervalId = null;
let trialOpen = false;
let adminSessionsCache = [];

function nextPage(id) {
    const pages = document.querySelectorAll(".page");
    const targetPage = document.getElementById(id);

    // Smooth transition: fade out active, then fade in new
    pages.forEach((page) => {
        if (page.classList.contains("active")) {
            page.style.opacity = "0";
            page.style.transform = "translateY(-8px)";
            setTimeout(() => {
                page.classList.remove("active");
                page.style.opacity = "";
                page.style.transform = "";

                targetPage.classList.add("active");
                // The CSS animation @keyframes fadeUp handles the entry
            }, 200);
        }
    });

    // If no page is active yet (initial load)
    if (!document.querySelector(".page.active")) {
        targetPage.classList.add("active");
    }
}

function goHome() {
    clearTrialTimers();
    clearVideoElements();
    trialOpen = false;
    currentRespondent = null;
    clearAdminLoginForm();
    nextPage("roleSelect");
}

function openRespondentFlow() {
    clearTrialTimers();
    clearVideoElements();
    trialOpen = false;
    currentRespondent = null;
    formMessage.textContent = "";
    respondentNameInput.value = "";
    respondentSectionInput.value = "";
    nextPage("respondentInfo");
}

function goToConsent() {
    const name = respondentNameInput.value.trim();
    const section = respondentSectionInput.value.trim();

    if (!name || !section) {
        formMessage.textContent = "Please enter both Name and Block / Section.";
        return;
    }

    currentRespondent = { name, section };
    formMessage.textContent = "";
    nextPage("consent");
}

async function openAdminDashboard() {
    if (!isAdminLoggedIn()) {
        openAdminLogin();
        return;
    }

    clearTrialTimers();
    clearVideoElements();
    trialOpen = false;
    
    // Switch page first for better UX
    nextPage("adminDashboard");
    
    // Then load the data
    await renderAdminDashboard();
}

function openAdminLogin() {
    clearTrialTimers();
    clearVideoElements();
    trialOpen = false;
    clearAdminLoginForm();
    nextPage("adminLogin");
}

function clearAdminLoginForm() {
    adminEmailInput.value = "";
    adminPasswordInput.value = "";
    adminLoginMessage.textContent = "";
    adminLoginMessage.classList.remove("is-error", "is-success");
}

function isAdminLoggedIn() {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === "true";
}

function setAdminMessage(message, type) {
    adminLoginMessage.textContent = message;
    adminLoginMessage.classList.remove("is-error", "is-success");

    if (type) {
        adminLoginMessage.classList.add(type);
    }
}

function submitAdminLogin() {
    const email = adminEmailInput.value.trim();
    const password = adminPasswordInput.value;

    if (!email || !password) {
        setAdminMessage("Please enter both email and password.", "is-error");
        return;
    }

    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, "true");
        setAdminMessage("Login successful. Opening dashboard...", "is-success");
        renderAdminDashboard();
        nextPage("adminDashboard");
        return;
    }

    setAdminMessage("Invalid admin email or password.", "is-error");
}

function logoutAdmin() {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    openAdminLogin();
}

function shuffleArray(items) {
    return [...items].sort(() => Math.random() - 0.5);
}

function getScenarioId(fileName) {
    const matched = fileName.match(/(\d+)/);
    return matched ? Number(matched[1]) : 0;
}

function buildSetTrials() {
    return Object.fromEntries(
        setOrder.map((setName) => [
            setName,
            shuffleArray(videoGroups[setName]).map((videoFile) => {
                const scenarioId = getScenarioId(videoFile);
                return {
                    setName,
                    setLabel: setLabels[setName],
                    trialInSet: scenarioId,
                    scenarioId,
                    videoFile,
                    correctAnswer: scenarioAnswerKey[scenarioId] || "not_risky"
                };
            })
        ])
    );
}

function getCurrentSetName() {
    return setOrder[currentSetIndex];
}

function getCurrentSetTrials() {
    return setTrials[getCurrentSetName()] || [];
}

function setResponseButtonsDisabled(disabled) {
    responseButtons.forEach((button) => {
        button.disabled = disabled;
    });
}

function clearTrialTimers() {
    clearTimeout(trialTimeoutId);
    clearInterval(countdownIntervalId);
    trialTimeoutId = null;
    countdownIntervalId = null;
}

function clearVideoElements() {
    [leftVideo, rightVideo].forEach((video) => {
        video.pause();
        video.removeAttribute("src");
        video.load();
    });
}

function updateProgressText(setName, trialIndex, totalTrials) {
    setLabel.textContent = `Level: ${setLabels[setName]}`;
    trialProgress.textContent = `Trial ${trialIndex + 1} of ${totalTrials}`;
}

function updateTimer(secondsLeft) {
    timerText.textContent = `${secondsLeft}s left`;
    const percentage = (secondsLeft / TRIAL_DURATION_SECONDS) * 100;
    if (trialProgressBar) {
        trialProgressBar.style.width = `${percentage}%`;

        // Change color as time runs low
        if (percentage < 30) {
            trialProgressBar.style.filter = "hue-rotate(-50deg) brightness(1.2)";
        } else {
            trialProgressBar.style.filter = "";
        }
    }
}

function startExperiment() {
    if (!currentRespondent) {
        openRespondentFlow();
        return;
    }

    setTrials = buildSetTrials();
    currentSetIndex = 0;
    currentTrialInSet = 0;
    responses = [];
    nextPage("trial");
    runTrial();
}

function runTrial() {
    clearTrialTimers();

    const currentSetName = getCurrentSetName();
    const currentTrials = getCurrentSetTrials();

    if (!currentSetName || currentTrialInSet >= currentTrials.length) {
        finishExperiment();
        return;
    }

    const trial = currentTrials[currentTrialInSet];

    updateProgressText(currentSetName, currentTrialInSet, currentTrials.length);
    updateTimer(TRIAL_DURATION_SECONDS);
    responseHint.textContent = "Click a button or press R / N on the keyboard.";
    setResponseButtonsDisabled(false);

    // Reset video states and ensure they are ready to play
    [leftVideo, rightVideo].forEach(video => {
        video.pause();
        video.currentTime = 0;
        video.src = trial.videoFile;
        video.load(); // Forces the browser to reload the video source
    });

    // We use a small delay or the 'canplay' event to ensure the video is ready
    const playVideos = () => {
        leftVideo.play().catch(e => console.warn("Left video play failed:", e));
        rightVideo.play().catch(e => console.warn("Right video play failed:", e));
    };

    // If the video is already ready, play it; otherwise wait for canplay
    if (leftVideo.readyState >= 3) {
        playVideos();
    } else {
        leftVideo.oncanplay = playVideos;
    }

    startTime = Date.now();
    trialOpen = true;

    countdownIntervalId = setInterval(() => {
        const elapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
        const secondsLeft = Math.max(0, TRIAL_DURATION_SECONDS - elapsedSeconds);
        updateTimer(secondsLeft);

        if (secondsLeft === 0) {
            clearInterval(countdownIntervalId);
            countdownIntervalId = null;
        }
    }, 250);

    trialTimeoutId = setTimeout(() => {
        saveResponse(null);
    }, TRIAL_DURATION_SECONDS * 1000);
}

function continueToNextSet() {
    currentSetIndex++;
    currentTrialInSet = 0;

    if (currentSetIndex >= setOrder.length) {
        finishExperiment();
        return;
    }

    nextPage("trial");
    runTrial();
}

function showSetBreak() {
    const completedSetName = getCurrentSetName();
    const nextSetName = setOrder[currentSetIndex + 1];

    if (!nextSetName) {
        finishExperiment();
        return;
    }

    setBreakTitle.textContent = `${setLabels[completedSetName]} Complete`;
    setBreakText.textContent = `Please answer the questionnaire provided by the experimenters before continuing to ${setLabels[nextSetName]}.`;
    continueSetBtn.textContent = `Continue to ${setLabels[nextSetName]}`;
    clearVideoElements();
    nextPage("setBreak");
}

function finishExperiment() {
    clearTrialTimers();
    clearVideoElements();
    trialOpen = false;
    setResponseButtonsDisabled(true);

    const session = buildRespondentSession();
    storeRespondentSession(session);

    endMessage.textContent = `${currentRespondent.name}, your responses have been recorded. Overall accuracy: ${formatPercent(session.accuracy)}.`;
    nextPage("end");
}

function buildSetStatsFromResponses(sessionResponses) {
    return Object.fromEntries(
        setOrder.map((setName) => {
            const setResponses = sessionResponses.filter((response) => response.setName === setName);
            const correctCount = setResponses.filter((response) => response.isCorrect).length;
            const averageResponseTime = setResponses.length
                ? setResponses.reduce((sum, response) => sum + Number(response.rt || 0), 0) / setResponses.length
                : 0;

            return [
                setName,
                {
                    totalTrials: setResponses.length,
                    correctCount,
                    accuracy: setResponses.length ? correctCount / setResponses.length : 0,
                    averageRt: Number(averageResponseTime.toFixed(2))
                }
            ];
        })
    );
}

function buildRespondentSession() {
    const correctCount = responses.filter((response) => response.isCorrect).length;
    const totalTrials = responses.length;
    const averageResponseTime = totalTrials
        ? responses.reduce((sum, response) => sum + response.rt, 0) / totalTrials
        : 0;

    return {
        id: `session-${Date.now()}`,
        name: currentRespondent.name,
        section: currentRespondent.section,
        submittedAt: new Date().toISOString(),
        totalTrials,
        correctCount,
        accuracy: totalTrials ? correctCount / totalTrials : 0,
        averageRt: Number(averageResponseTime.toFixed(2)),
        setStats: buildSetStatsFromResponses(responses),
        responses
    };
}

function storeRespondentSession(session) {
    // Always save locally first
    const storedSessions = getStoredSessions();
    storedSessions.push(session);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storedSessions));

    // Sync to Google Sheets if URL is provided
    if (GOOGLE_SHEET_URL) {
        syncToExternalService(session, "INSERT");
    }
}

function updateSyncStatus(message, type) {
    const statusEl = document.getElementById("syncStatus");
    if (!statusEl) return;
    
    statusEl.textContent = `Cloud Status: ${message}`;
    statusEl.classList.remove("success", "error");
    if (type) statusEl.classList.add(type);
}

async function fetchAllSessionsFromCloud() {
    if (!GOOGLE_SHEET_URL) {
        updateSyncStatus("No URL configured", "error");
        return getStoredSessions();
    }

    try {
        updateSyncStatus("Connecting to cloud...", "");
        
        // Simpler URL construction to avoid potential issues
        const connector = GOOGLE_SHEET_URL.includes("?") ? "&" : "?";
        const fetchUrl = `${GOOGLE_SHEET_URL}${connector}action=FETCH_ALL&_cb=${Date.now()}`;

        const response = await fetch(fetchUrl, {
            method: "GET",
            // Remove mode: 'cors' to let the browser use default behavior for redirects
            headers: {
                "Accept": "application/json"
            }
        });

        if (!response.ok) throw new Error(`Server returned ${response.status}`);

        const data = await response.json();
        
        if (!data || data.result === "error") {
            throw new Error(data?.message || data?.error || "Invalid response from cloud");
        }

        const cloudSessions = (data.sessions || []).map(row => {
            let responses = [];
            try {
                responses = typeof row.responsesJson === 'string' ? JSON.parse(row.responsesJson) : (row.responsesJson || []);
            } catch (e) {
                console.warn("Failed to parse responses for session:", row.id);
                responses = [];
            }

            return {
                id: row.id,
                name: row.name,
                section: row.section,
                submittedAt: row.submittedAt,
                totalTrials: Number(row.totalTrials || 0),
                correctCount: Number(row.correctCount || 0),
                accuracy: Number(row.accuracy || 0),
                averageRt: Number(row.averageRt || 0),
                setStats: {
                    normal: { accuracy: Number(row.normalAccuracy || 0) },
                    moderate: { accuracy: Number(row.moderateAccuracy || 0) },
                    high: { accuracy: Number(row.highAccuracy || 0) }
                },
                responses: responses
            };
        });

        // Source of truth: Cloud data
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cloudSessions));
        
        const now = new Date().toLocaleTimeString();
        updateSyncStatus(`Synced successfully at ${now}`, "success");
        return cloudSessions;
    } catch (error) {
        console.error("Cloud fetch failed:", error);
        
        // Fallback to local data but show the error
        const localData = getStoredSessions();
        updateSyncStatus(`Sync failed. Using local data (${error.message})`, "error");
        return localData;
    }
}

async function syncToExternalService(session, action) {
    if (!GOOGLE_SHEET_URL) return;

    try {
        console.log(`Attempting global sync (${action}) for:`, session?.id);
        
        const payload = {
            action: action,
            id: session?.id || null,
            name: session?.name || null,
            section: session?.section || null,
            submittedAt: session?.submittedAt || null,
            totalTrials: session?.totalTrials || 0,
            correctCount: session?.correctCount || 0,
            accuracy: session?.accuracy || 0,
            averageRt: session?.averageRt || 0,
            normalAccuracy: session?.setStats?.normal?.accuracy || 0,
            moderateAccuracy: session?.setStats?.moderate?.accuracy || 0,
            highAccuracy: session?.setStats?.high?.accuracy || 0,
            responsesJson: session ? JSON.stringify(session.responses || []) : "[]"
        };

        // We use text/plain to avoid CORS preflight, but we still wait for it to be sent
        await fetch(GOOGLE_SHEET_URL, {
            method: "POST",
            mode: "no-cors", // This means we can't read the response, but the data is sent
            headers: { "Content-Type": "text/plain" },
            body: JSON.stringify(payload)
        });
        
        console.log(`Global sync (${action}) request sent to cloud.`);
    } catch (error) {
        console.error("Global sync failed:", error);
    }
}

async function deleteSessionFromCloud(sessionId) {
    if (!GOOGLE_SHEET_URL) return false;

    try {
        await syncToExternalService({ id: sessionId }, "DELETE");
        return true;
    } catch (error) {
        console.error("Failed to delete from cloud:", error);
        return false;
    }
}

function getStoredSessions() {
    try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
        return Array.isArray(stored) ? stored : [];
    } catch (error) {
        return [];
    }
}

function normalizeSession(session) {
    const normalizedResponses = Array.isArray(session.responses) ? session.responses : [];
    return {
        ...session,
        totalTrials: Number(session.totalTrials ?? normalizedResponses.length),
        accuracy: Number(session.accuracy ?? 0),
        averageRt: Number(session.averageRt ?? 0),
        setStats: session.setStats || buildSetStatsFromResponses(normalizedResponses),
        responses: normalizedResponses
    };
}

async function renderAdminDashboard() {
    const refreshBtn = document.getElementById("refreshDataBtn");
    if (refreshBtn) {
        refreshBtn.disabled = true;
        refreshBtn.textContent = "Syncing...";
    }

    // Fetch latest data from cloud
    const sessions = await fetchAllSessionsFromCloud();
    adminSessionsCache = sessions;

    const allResponses = sessions.flatMap((session) =>
        session.responses.map((response) => ({
            name: session.name,
            section: session.section,
            ...response
        }))
    );

    totalRespondents.textContent = String(sessions.length);
    averageAccuracy.textContent = formatPercent(calculateAverageAccuracy(sessions));
    averageRt.textContent = `${calculateAverageRt(allResponses).toFixed(2)}s`;

    adminSetSummaryBody.innerHTML = buildGlobalSetSummaryRows(allResponses);
    adminSessionsBody.innerHTML = sessions
        .map((session, index) => {
            const setStats = session.setStats || buildSetStatsFromResponses(session.responses);

            return `
                <tr>
                    <td>${escapeHtml(session.name)}</td>
                    <td>${escapeHtml(session.section)}</td>
                    <td>${session.totalTrials}</td>
                    <td>${formatPercent(setStats.normal?.accuracy || 0)}</td>
                    <td>${formatPercent(setStats.moderate?.accuracy || 0)}</td>
                    <td>${formatPercent(setStats.high?.accuracy || 0)}</td>
                    <td>${formatPercent(session.accuracy)}</td>
                    <td>${Number(session.averageRt).toFixed(2)}s</td>
                    <td>
                        <button onclick="viewRespondentResults(${index})">View</button>
                        <button class="danger small" onclick="deleteRespondent(${index})">Delete</button>
                    </td>
                </tr>
            `;
        })
        .join("");

    adminResponsesBody.innerHTML = "";
    selectedRespondentTitle.textContent = sessions.length
        ? "Choose a respondent from the list above to view the full results."
        : "No respondent selected.";
    adminEmptyState.textContent = sessions.length
        ? "Select a respondent to see the full trial results."
        : "No respondent data yet.";
    adminEmptyState.style.display = "block";

    if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = "Refresh Data";
    }
}

async function deleteRespondent(sessionIndex) {
    const session = adminSessionsCache[sessionIndex];
    if (!session) return;

    if (!confirm(`Are you sure you want to delete the results for "${session.name}"? This cannot be undone.`)) {
        return;
    }

    // Delete from cloud
    await deleteSessionFromCloud(session.id);

    // Remove from local cache
    adminSessionsCache.splice(sessionIndex, 1);

    // Update local storage
    localStorage.setItem(STORAGE_KEY, JSON.stringify(adminSessionsCache));

    // Refresh the dashboard
    await renderAdminDashboard();
}

function viewRespondentResults(sessionIndex) {
    const session = adminSessionsCache[sessionIndex];

    if (!session) {
        selectedRespondentTitle.textContent = "Respondent results could not be found.";
        adminResponsesBody.innerHTML = "";
        adminEmptyState.textContent = "Unable to load the selected respondent.";
        adminEmptyState.style.display = "block";
        return;
    }

    selectedRespondentTitle.textContent = `${session.name} - ${session.section}`;
    adminResponsesBody.innerHTML = session.responses
        .map(
            (response) => `
                <tr>
                    <td>${escapeHtml(setLabels[response.setName] || response.setName || "-")}</td>
                    <td>${response.trialInSet ?? response.trial ?? "-"}</td>
                    <td>Scenario ${response.scenarioId ?? "-"}</td>
                    <td>${escapeHtml(answerLabels[response.correctAnswer] || "-")}</td>
                    <td>${escapeHtml(answerLabels[response.answer] || answerLabels.no_response)}</td>
                    <td>
                        <span class="status-pill ${response.isCorrect ? "status-correct" : "status-incorrect"}">
                            ${response.isCorrect ? "Correct" : "Incorrect"}
                        </span>
                    </td>
                    <td>${Number(response.rt || 0).toFixed(2)}s</td>
                </tr>
            `
        )
        .join("");

    adminEmptyState.textContent = "This respondent has no recorded trial results.";
    adminEmptyState.style.display = session.responses.length ? "none" : "block";
}

function buildGlobalSetSummaryRows(allResponses) {
    return setOrder
        .map((setName) => {
            const setResponses = allResponses.filter((response) => response.setName === setName);
            const correctCount = setResponses.filter((response) => response.isCorrect).length;
            const averageResponseTime = setResponses.length
                ? setResponses.reduce((sum, response) => sum + Number(response.rt || 0), 0) / setResponses.length
                : 0;

            return `
                <tr>
                    <td>${setLabels[setName]}</td>
                    <td>${setResponses.length}</td>
                    <td>${correctCount}</td>
                    <td>${formatPercent(setResponses.length ? correctCount / setResponses.length : 0)}</td>
                    <td>${averageResponseTime.toFixed(2)}s</td>
                </tr>
            `;
        })
        .join("");
}

function calculateAverageAccuracy(sessions) {
    if (!sessions.length) {
        return 0;
    }

    const totalAccuracy = sessions.reduce((sum, session) => sum + Number(session.accuracy || 0), 0);
    return totalAccuracy / sessions.length;
}

function calculateAverageRt(allResponses) {
    if (!allResponses.length) {
        return 0;
    }

    const totalRt = allResponses.reduce((sum, response) => sum + Number(response.rt || 0), 0);
    return totalRt / allResponses.length;
}

function formatPercent(value) {
    return `${(value * 100).toFixed(1)}%`;
}

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

document.addEventListener("keydown", function (event) {
    const key = event.key.toLowerCase();
    const instructionsActive = document.getElementById("instructions").classList.contains("active");
    const adminLoginActive = document.getElementById("adminLogin").classList.contains("active");

    if (adminLoginActive && key === "enter") {
        submitAdminLogin();
    } else if (instructionsActive && key === " ") {
        event.preventDefault();
        startExperiment();
    } else if (key === "r") {
        saveResponse("risky");
    } else if (key === "n") {
        saveResponse("not_risky");
    }
});

function saveResponse(answer) {
    if (!trialOpen) {
        return;
    }

    const currentSetName = getCurrentSetName();
    const trial = getCurrentSetTrials()[currentTrialInSet];
    const rt = Number(((Date.now() - startTime) / 1000).toFixed(2));
    const finalAnswer = answer === null ? "no_response" : answer;

    trialOpen = false;
    clearTrialTimers();
    setResponseButtonsDisabled(true);

    // Add visual feedback to the clicked button
    if (answer === "risky") {
        document.getElementById("riskyBtn").classList.add("is-pressed");
    } else if (answer === "not_risky") {
        document.getElementById("notRiskyBtn").classList.add("is-pressed");
    }

    responses.push({
        setName: currentSetName,
        setLabel: setLabels[currentSetName],
        trialInSet: currentTrialInSet + 1,
        scenarioId: trial.scenarioId,
        leftVideo: trial.videoFile,
        rightVideo: trial.videoFile,
        correctAnswer: trial.correctAnswer,
        answer: finalAnswer,
        isCorrect: finalAnswer === trial.correctAnswer,
        rt
    });

    responseHint.textContent = answer === null
        ? "Time is up. Moving to the next trial."
        : "Response recorded. Loading the next trial.";

    currentTrialInSet++;

    const delay = 600; // Small delay for visual feedback

    if (currentTrialInSet >= getCurrentSetTrials().length) {
        setTimeout(() => {
            responseButtons.forEach(btn => btn.classList.remove("is-pressed"));
            showSetBreak();
        }, delay);
        return;
    }

    setTimeout(() => {
        responseButtons.forEach(btn => btn.classList.remove("is-pressed"));
        runTrial();
    }, delay);
}

function endExperiment() {
    clearTrialTimers();
    clearVideoElements();
    trialOpen = false;
    setResponseButtonsDisabled(true);
    currentRespondent = null;
    endMessage.textContent = "You chose not to participate in the experiment.";
    nextPage("end");
}
