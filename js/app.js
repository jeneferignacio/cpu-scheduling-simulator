
(function () {
    "use strict";

    const $ = id => document.getElementById(id);

    const MAX_PROCESSES = 30;
    const MAX_ARRIVAL_TIME = 1000;
    const MAX_BURST_TIME = 1000;
    const MAX_PRIORITY = 1000;
    const MAX_QUANTUM = 1000;

    const palette = [
        "#e8a3c9", "#c8b2e8", "#9fcfc7", "#e8bd91",
        "#a8b9e8", "#d99ab1", "#a9c4df", "#d4b4a0",
        "#c4a7d9", "#b4cfa7"
    ];

    const names = {
        fcfs: "First Come, First Served (FCFS)",
        sjf: "Shortest Job First (SJF)",
        rr: "Round Robin (RR)",
        priority: "Priority Scheduling"
    };

    const descriptions = {
        fcfs: [
            "Ⅰ",
            "First Come, First Served",
            "Processes execute in arrival order. Once a process starts, it runs until completion."
        ],
        sjf: [
            "⌁",
            "Shortest Job First",
            "The ready process with the shortest burst time is selected. A running process is not interrupted."
        ],
        rr: [
            "↻",
            "Round Robin",
            "Each ready process receives up to one time quantum. Unfinished processes return to the end of the ready queue."
        ],
        priority: [
            "✦",
            "Priority Scheduling",
            "The ready process with the highest priority is selected. Priority 1 is highest by default."
        ]
    };

    let processCount = 0;
    let selectedAlgorithm = "fcfs";
    let allResults = null;
    let lastResults = null;
    let lastProcesses = null;
    let lastQuantum = 4;

    // ==========================================
    // PROCESS INPUTS
    // ==========================================

    function restrictToNumbers(input) {
        input.type = "text";
        input.inputMode = "decimal";
        input.autocomplete = "off";

        // Allow digits, minus signs, and decimal points.
        // Validation will reject negative and decimal values.
        input.addEventListener("beforeinput", event => {
            if (
                event.data !== null &&
                event.inputType.startsWith("insert") &&
                /[^0-9.-]/.test(event.data)
            ) {
                event.preventDefault();
            }
        });

        // Clean pasted content and unsupported characters.
        input.addEventListener("input", () => {
            const position = input.selectionStart;
            const cleanValue = input.value.replace(/[^0-9.-]/g, "");

            if (input.value !== cleanValue) {
                input.value = cleanValue;

                if (position !== null) {
                    const newPosition = Math.min(
                        position,
                        cleanValue.length
                    );

                    input.setSelectionRange(newPosition, newPosition);
                }
            }

            input.removeAttribute("aria-invalid");
            status("");
        });
    }

    function makeInput(value, label, field) {
        const input = document.createElement("input");

        restrictToNumbers(input);

        input.value = value;
        input.dataset.field = field;
        input.setAttribute("aria-label", label);

        return input;
    }

    function updateAddButton() {
        const button = $("addProcess");

        if (!button) return;

        const count = $("processRows").children.length;

        button.disabled = count >= MAX_PROCESSES;
        button.title = count >= MAX_PROCESSES
            ? `Maximum of ${MAX_PROCESSES} processes reached.`
            : "Add another process";
    }

    function addProcess(values = {}) {
        const currentCount = $("processRows").children.length;

        if (currentCount >= MAX_PROCESSES) {
            status(
                `You can only add up to ${MAX_PROCESSES} processes.`,
                true
            );
            updateAddButton();
            return;
        }

        processCount++;

        const row = document.createElement("tr");
        row.dataset.order = String(processCount);

        const id = document.createElement("td");
        id.className = "process-id";
        id.textContent = `P${processCount}`;

        const at = document.createElement("td");
        at.append(
            makeInput(
                values.at ?? 0,
                `P${processCount} arrival time`,
                "at"
            )
        );

        const bt = document.createElement("td");
        bt.append(
            makeInput(
                values.bt ?? 5,
                `P${processCount} burst time`,
                "bt"
            )
        );

        const priority = document.createElement("td");
        priority.append(
            makeInput(
                values.priority ?? 1,
                `P${processCount} priority`,
                "priority"
            )
        );

        const removeCell = document.createElement("td");

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "remove-button";
        removeButton.textContent = "×";
        removeButton.setAttribute(
            "aria-label",
            `Remove P${processCount}`
        );

        removeButton.addEventListener("click", () => {
            if ($("processRows").children.length <= 1) {
                status("At least one process must remain.", true);
                return;
            }

            row.remove();
            renumber();
            invalidateResults();
            status("Process removed.");
        });

        removeCell.append(removeButton);

        row.append(id, at, bt, priority, removeCell);

        $("processRows").append(row);

        renumber();
        updateAddButton();
    }

    function renumber() {
        [...$("processRows").rows].forEach((row, index) => {
            const id = `P${index + 1}`;

            row.dataset.order = String(index + 1);
            row.cells[0].textContent = id;

            row.querySelectorAll("input").forEach(input => {
                input.setAttribute(
                    "aria-label",
                    `${id} ${input.dataset.field}`
                );
            });

            row.querySelector(".remove-button").setAttribute(
                "aria-label",
                `Remove ${id}`
            );
        });

        processCount = $("processRows").children.length;

        updateAddButton();
    }

    // ==========================================
    // INPUT VALIDATION
    // ==========================================

    function validateWholeNumber(value) {
        return (
            /^\d+$/.test(value) &&
            Number.isSafeInteger(Number(value))
        );
    }

    function readProcesses() {
        const rows = [...$("processRows").rows];

        if (!rows.length) {
            throw new Error("Add at least one process.");
        }

        if (rows.length > MAX_PROCESSES) {
            throw new Error(
                `You can only simulate up to ${MAX_PROCESSES} processes.`
            );
        }

        return rows.map((row, index) => {
            const inputs = [...row.querySelectorAll("input")];

            inputs.forEach(input => {
                input.removeAttribute("aria-invalid");
            });

            const values = {};

            inputs.forEach(input => {
                values[input.dataset.field] = input.value.trim();
            });

            function invalid(field, message) {
                const input = inputs.find(
                    item => item.dataset.field === field
                );

                if (input) {
                    input.setAttribute("aria-invalid", "true");
                    input.focus();
                }

                throw new Error(`P${index + 1}: ${message}`);
            }

            // Empty field validation.
            for (const field of ["at", "bt", "priority"]) {
                if (values[field] === "") {
                    invalid(field, "This field cannot be empty.");
                }
            }

            // Arrival Time: 0–1000.
            if (!validateWholeNumber(values.at)) {
                invalid(
                    "at",
                    "Arrival Time must be a whole number from 0 to 1,000."
                );
            }

            const at = Number(values.at);

            if (at < 0 || at > MAX_ARRIVAL_TIME) {
                invalid(
                    "at",
                    "Arrival Time must be between 0 and 1,000 ms."
                );
            }

            // Burst Time: 1–1000.
            if (!validateWholeNumber(values.bt)) {
                invalid(
                    "bt",
                    "Burst Time must be a positive whole number from 1 to 1,000."
                );
            }

            const bt = Number(values.bt);

            if (bt < 1 || bt > MAX_BURST_TIME) {
                invalid(
                    "bt",
                    "Burst Time must be between 1 and 1,000 ms."
                );
            }

            // Priority: 1–1000.
            if (!validateWholeNumber(values.priority)) {
                invalid(
                    "priority",
                    "Priority must be a positive whole number from 1 to 1,000."
                );
            }

            const priority = Number(values.priority);

            if (priority < 1 || priority > MAX_PRIORITY) {
                invalid(
                    "priority",
                    "Priority must be between 1 and 1,000."
                );
            }

            return {
                id: `P${index + 1}`,
                order: index + 1,
                at,
                bt,
                priority
            };
        });
    }

    function readQuantum() {
        const input = $("quantum");
        const raw = input.value.trim();

        input.removeAttribute("aria-invalid");

        if (raw === "") {
            input.setAttribute("aria-invalid", "true");
            input.focus();

            throw new Error("Time Quantum cannot be empty.");
        }

        if (!validateWholeNumber(raw)) {
            input.setAttribute("aria-invalid", "true");
            input.focus();

            throw new Error(
                "Time Quantum must be a positive whole number from 1 to 1,000."
            );
        }

        const quantum = Number(raw);

        if (quantum < 1 || quantum > MAX_QUANTUM) {
            input.setAttribute("aria-invalid", "true");
            input.focus();

            throw new Error(
                "Time Quantum must be between 1 and 1,000 ms."
            );
        }

        return quantum;
    }

    // ==========================================
    // STATUS AND FORMATTING
    // ==========================================

    function status(message, error = false) {
        $("statusMessage").textContent = message;
        $("statusMessage").classList.toggle("error", error);
    }

    function fmt(value) {
        return Number(value).toFixed(2);
    }

    // ==========================================
    // RESULTS RESET HELPERS
    // ==========================================

    function clearResults() {
        allResults = null;
        lastResults = null;
        lastProcesses = null;

        $("ganttChart").innerHTML =
            '<div class="empty-state">Your Gantt chart will appear here after simulation.</div>';

        $("ganttLegend").replaceChildren();

        $("resultRows").innerHTML =
            '<tr><td colspan="4" class="muted-cell">No results yet.</td></tr>';

        $("metricGrid").innerHTML = `
            <div class="metric">
                <span>TWT</span>
                <strong>—</strong>
                <small>Total Waiting Time</small>
            </div>
            <div class="metric">
                <span>AWT</span>
                <strong>—</strong>
                <small>Average Waiting Time</small>
            </div>
            <div class="metric">
                <span>TTAT</span>
                <strong>—</strong>
                <small>Total Turnaround Time</small>
            </div>
            <div class="metric">
                <span>ATAT</span>
                <strong>—</strong>
                <small>Average Turnaround Time</small>
            </div>
        `;

        $("comparisonRows").innerHTML =
            '<tr><td colspan="5" class="muted-cell">Run a simulation to compare algorithms.</td></tr>';

        $("observation").textContent =
            "The observation report will appear after simulation.";

        $("activeAlgorithm").textContent = "Not simulated";

        $("resultSubtitle").textContent =
            "Run a simulation to view the schedule and calculations.";

        $("resultQuantumNote").textContent = "";

        updateResultsSwitcher();
    }

    function clearValidation() {
        document.querySelectorAll(
            '#processRows input[aria-invalid="true"], #quantum[aria-invalid="true"]'
        ).forEach(input => {
            input.removeAttribute("aria-invalid");
        });
    }

    function invalidateResults() {
        clearResults();
    }

    // ==========================================
    // NAVIGATION
    // ==========================================

    function navigate(page) {
        document.querySelectorAll(".page-view").forEach(view => {
            view.classList.toggle(
                "active",
                view.id === `page-${page}`
            );
        });

        document.querySelectorAll(".nav-item").forEach(item => {
            item.classList.toggle(
                "active",
                item.dataset.page === page
            );
        });

        if ($("pageBreadcrumb")) {
            $("pageBreadcrumb").textContent =
                page === "learning"
                    ? "Learn More"
                    : page.charAt(0).toUpperCase() + page.slice(1);
        }

        if ($("sidebar")) {
            $("sidebar").classList.remove("mobile-open");
        }

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    // ==========================================
    // SCHEDULING METHOD SELECTION
    // ==========================================

    function chooseAlgorithm(key) {
        if (!names[key]) return;

        selectedAlgorithm = key;

        document.querySelectorAll(".method-select-card").forEach(card => {
            const active = card.dataset.algorithm === key;

            card.classList.toggle("selected", active);
            card.setAttribute("aria-pressed", String(active));
        });

        $("quantumField").classList.toggle(
            "hidden",
            key !== "rr"
        );

        $("priorityFixed").classList.toggle(
            "hidden",
            key !== "priority"
        );

        const description = descriptions[key];

        const icon = $("methodDescription").querySelector(
            ".description-icon"
        );

        const title = $("methodDescription").querySelector("strong");
        const paragraph = $("methodDescription").querySelector("p");

        if (icon) icon.textContent = description[0];
        if (title) title.textContent = description[1];
        if (paragraph) paragraph.textContent = description[2];

        updateResultsSwitcher();
    }

    // ==========================================
    // RESULTS TAB METHOD SWITCHER
    // ==========================================

    function updateResultsSwitcher() {
        document.querySelectorAll("[data-result-algorithm]").forEach(button => {
            const active =
                button.dataset.resultAlgorithm === selectedAlgorithm;

            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    function switchResultsMethod(key) {
        if (!names[key]) return;

        if (!allResults || !allResults[key]) {
            status(
                "Run a simulation first to compare scheduling methods.",
                true
            );
            return;
        }

        selectedAlgorithm = key;
        lastResults = allResults[key];

        chooseAlgorithm(key);

        renderGantt(lastResults);
        renderRows(lastResults);

        $("activeAlgorithm").textContent = names[key];

        $("resultSubtitle").textContent =
            `${lastProcesses.length} processes · ${names[key]}`;

        updateResultsSwitcher();

        $("resultQuantumNote").textContent = key === "rr"
            ? `Round Robin time quantum: ${lastQuantum} ms`
            : "";

        status(`${names[key]} results are now displayed.`);
    }

    // ==========================================
    // GANTT CHART
    // ==========================================

    function renderGantt(result) {
        const chart = $("ganttChart");

        if (!chart) return;

        chart.replaceChildren();

        const track = document.createElement("div");
        track.className = "gantt-track";

        const times = document.createElement("div");
        times.className = "gantt-times";

        const used = new Set();

        result.segments.forEach(segment => {
            const duration = segment.end - segment.start;

            const block = document.createElement("div");

            block.className =
                `gantt-segment${segment.id === "IDLE" ? " idle" : ""}`;

            block.style.flex = `${duration} 1 0%`;

            if (segment.id === "IDLE") {
                block.textContent = "IDLE";
            } else {
                block.style.background =
                    palette[
                        (Number(segment.id.slice(1)) - 1) % palette.length
                    ];

                block.textContent = segment.id;
                used.add(segment.id);
            }

            block.title =
                `${segment.id}: ${segment.start}–${segment.end} ms`;

            track.append(block);

            const mark = document.createElement("div");

            mark.className = "gantt-time";
            mark.style.flex = `${duration} 1 0%`;
            mark.textContent = `${segment.start} ms`;

            times.append(mark);
        });

        if (result.segments.length) {
            const end = document.createElement("div");

            end.className = "gantt-time";
            end.style.flex = "0 0 auto";
            end.textContent = `${result.segments.at(-1).end} ms`;

            times.append(end);
        }

        chart.append(track, times);

        const legend = $("ganttLegend");

        if (!legend) return;

        legend.replaceChildren();

        [...used]
            .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
            .forEach(id => {
                const item = document.createElement("span");
                item.className = "legend-item";

                const swatch = document.createElement("i");
                swatch.className = "legend-swatch";

                swatch.style.background =
                    palette[
                        (Number(id.slice(1)) - 1) % palette.length
                    ];

                item.append(
                    swatch,
                    document.createTextNode(id)
                );

                legend.append(item);
            });

        if (result.segments.some(segment => segment.id === "IDLE")) {
            const item = document.createElement("span");
            item.className = "legend-item";

            const swatch = document.createElement("i");
            swatch.className = "legend-swatch";
            swatch.style.background = "#514354";

            item.append(
                swatch,
                document.createTextNode("CPU Idle")
            );

            legend.append(item);
        }
    }

    // ==========================================
    // PROCESS RESULTS
    // ==========================================

    function renderRows(result) {
        const body = $("resultRows");

        if (!body) return;

        body.replaceChildren();

        [...result.rows]
            .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)))
            .forEach(process => {
                const row = document.createElement("tr");

                [
                    process.id,
                    `${fmt(process.ct)} ms`,
                    `${fmt(process.tat)} ms`,
                    `${fmt(process.wt)} ms`
                ].forEach(value => {
                    const cell = document.createElement("td");
                    cell.textContent = value;
                    row.append(cell);
                });

                body.append(row);
            });

        const metrics = [
            ["TWT", result.twt, "Total Waiting Time"],
            ["AWT", result.awt, "Average Waiting Time"],
            ["TTAT", result.ttat, "Total Turnaround Time"],
            ["ATAT", result.atat, "Average Turnaround Time"]
        ];

        const grid = $("metricGrid");

        if (!grid) return;

        grid.replaceChildren();

        metrics.forEach(([label, value, description]) => {
            const box = document.createElement("div");
            box.className = "metric";

            const metricLabel = document.createElement("span");
            metricLabel.textContent = label;

            const metricValue = document.createElement("strong");
            metricValue.textContent = `${fmt(value)} ms`;

            const metricDescription = document.createElement("small");
            metricDescription.textContent = description;

            box.append(
                metricLabel,
                metricValue,
                metricDescription
            );

            grid.append(box);
        });
    }

    // ==========================================
    // ALGORITHM COMPARISON
    // ==========================================

    function renderComparison(results) {
        const entries = Object.entries(results);

        const bestValue = Math.min(
            ...entries.map(([, result]) => result.awt)
        );

        const best = entries
            .filter(([, result]) =>
                Math.abs(result.awt - bestValue) < 1e-9
            )
            .map(([key]) => names[key]);

        const body = $("comparisonRows");

        if (body) {
            body.replaceChildren();

            entries.forEach(([key, result]) => {
                const row = document.createElement("tr");

                if (Math.abs(result.awt - bestValue) < 1e-9) {
                    row.className = "comp-best";
                }

                [
                    names[key],
                    `${fmt(result.twt)} ms`,
                    `${fmt(result.awt)} ms`,
                    `${fmt(result.ttat)} ms`,
                    `${fmt(result.atat)} ms`
                ].forEach(value => {
                    const cell = document.createElement("td");
                    cell.textContent = value;
                    row.append(cell);
                });

                body.append(row);
            });
        }

        $("observation").textContent =
            best.length === 1
                ? `${best[0]} has the lowest average waiting time for this workload (${fmt(bestValue)} ms).`
                : `${best.join(" and ")} are tied for the lowest average waiting time (${fmt(bestValue)} ms).`;
    }

    // ==========================================
    // RUN SIMULATION
    // ==========================================

    function runSimulation() {
        try {
            clearValidation();

            const processes = readProcesses();

            let quantum = 4;

            if (selectedAlgorithm === "rr") {
                quantum = readQuantum();
            }

            lastProcesses = processes;
            lastQuantum = quantum;

            // Calculate all four algorithms using the same workload.
            allResults = {};

            ["fcfs", "sjf", "priority", "rr"].forEach(key => {
                allResults[key] = SchedulingAlgorithms.run(
                    processes,
                    key,
                    quantum
                );
            });

            lastResults = allResults[selectedAlgorithm];

            renderGantt(lastResults);
            renderRows(lastResults);
            renderComparison(allResults);

            $("activeAlgorithm").textContent =
                names[selectedAlgorithm];

            $("resultSubtitle").textContent =
                `${processes.length} processes · ${names[selectedAlgorithm]}`;

            updateResultsSwitcher();

            $("resultQuantumNote").textContent =
                selectedAlgorithm === "rr"
                    ? `Round Robin time quantum: ${lastQuantum} ms`
                    : "";

            status("Simulation completed.");

            navigate("results");

        } catch (error) {
            status(error.message, true);
        }
    }

    // ==========================================
    // CLEAR INPUTS
    // ==========================================

    function clearInputs() {
        // Keep all current rows but empty their fields.
        document.querySelectorAll("#processRows input").forEach(input => {
            input.value = "";
            input.removeAttribute("aria-invalid");
        });

        // Empty the Time Quantum too.
        $("quantum").value = "";
        $("quantum").removeAttribute("aria-invalid");

        // Clear old simulation results.
        clearResults();

        status("Inputs and previous results cleared.");
    }

    // ==========================================
    // RESET SIMULATOR
    // ==========================================

    function reset() {
        $("processRows").replaceChildren();

        processCount = 0;

        const defaultProcesses = [
            { at: 0, bt: 15, priority: 3 },
            { at: 1, bt: 8, priority: 2 },
            { at: 2, bt: 6, priority: 1 },
            { at: 3, bt: 10, priority: 4 },
            { at: 4, bt: 12, priority: 5 },
            { at: 6, bt: 7, priority: 2 }
        ];

        defaultProcesses.forEach(addProcess);

        $("quantum").value = "4";
        $("quantum").removeAttribute("aria-invalid");

        chooseAlgorithm("fcfs");

        clearValidation();
        clearResults();

        status("Default processes restored.");
    }

    // ==========================================
    // NAVIGATION EVENT LISTENERS
    // ==========================================

    function setupNavigation() {
        document.querySelectorAll("[data-page]").forEach(element => {
            element.addEventListener("click", () => {
                navigate(element.dataset.page);
            });
        });

        [
            ["overviewStart", "scheduler"],
            ["heroStart", "scheduler"],
            ["formulaLearn", "learning"],
            ["editWorkload", "scheduler"]
        ].forEach(([id, page]) => {
            if ($(id)) {
                $(id).addEventListener("click", () => navigate(page));
            }
        });

        document.querySelectorAll("[data-method]").forEach(element => {
            element.addEventListener("click", () => {
                chooseAlgorithm(element.dataset.method);
                navigate("scheduler");
            });
        });

        if ($("sidebarToggle")) {
            $("sidebarToggle").addEventListener("click", () => {
                $("sidebar").classList.toggle("collapsed");
            });
        }

        if ($("mobileMenu")) {
            $("mobileMenu").addEventListener("click", () => {
                $("sidebar").classList.toggle("mobile-open");
            });
        }
    }

    // ==========================================
    // AMBIENT PARTICLES AND CURSOR EFFECTS
    // ==========================================

    function setupEffects() {
        const dust = $("dustField");
        const sparkles = $("sparkleField");

        if (dust) {
            for (let i = 0; i < 65; i++) {
                const particle = document.createElement("i");

                particle.className = "ambient-dust";
                particle.style.left = `${Math.random() * 100}%`;
                particle.style.top = `${Math.random() * 100}%`;

                particle.style.setProperty(
                    "--duration",
                    `${4 + Math.random() * 7}s`
                );

                particle.style.setProperty(
                    "--delay",
                    `${Math.random() * -9}s`
                );

                dust.append(particle);
            }
        }

        if (sparkles) {
            for (let i = 0; i < 18; i++) {
                const sparkle = document.createElement("i");

                sparkle.className = "ambient-sparkle";
                sparkle.textContent = i % 3 === 0 ? "✧" : "·";

                sparkle.style.left = `${Math.random() * 100}%`;
                sparkle.style.top = `${Math.random() * 100}%`;

                sparkle.style.setProperty(
                    "--duration",
                    `${3 + Math.random() * 6}s`
                );

                sparkle.style.setProperty(
                    "--delay",
                    `${Math.random() * -8}s`
                );

                sparkles.append(sparkle);
            }
        }

        // CUSTOM GLOWING CURSOR AND TRAIL

        const aura = $("cursorAura");
        const orb = $("cursorOrb");
        const trailRoot = $("cursorTrail");

        const finePointer = window.matchMedia("(pointer: fine)").matches;
        const reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;

        if (!finePointer || reducedMotion || !aura || !orb || !trailRoot) {
            return;
        }

        const dots = [];
        const dotCount = 9;

        for (let i = 0; i < dotCount; i++) {
            const dot = document.createElement("span");

            dot.className = "cursor-trail-dot";

            dot.style.setProperty(
                "--dot-scale",
                String(1 - i * 0.075)
            );

            dot.style.opacity = String(0.72 - i * 0.065);

            trailRoot.append(dot);

            dots.push({
                el: dot,
                x: window.innerWidth / 2,
                y: window.innerHeight / 2
            });
        }

        let targetX = window.innerWidth / 2;
        let targetY = window.innerHeight / 2;
        let animationFrame = null;
        let initialized = false;

        function animateTrail() {
            dots.forEach((dot, index) => {
                const previous = index === 0
                    ? { x: targetX, y: targetY }
                    : dots[index - 1];

                const easing = index === 0 ? 0.34 : 0.28;

                dot.x += (previous.x - dot.x) * easing;
                dot.y += (previous.y - dot.y) * easing;

                dot.el.style.left = `${dot.x}px`;
                dot.el.style.top = `${dot.y}px`;
            });

            const last = dots[dots.length - 1];

            const distance =
                Math.abs(targetX - last.x) +
                Math.abs(targetY - last.y);

            if (distance > 0.45) {
                animationFrame = requestAnimationFrame(animateTrail);
            } else {
                animationFrame = null;
            }
        }

        document.addEventListener("pointermove", event => {
            targetX = event.clientX;
            targetY = event.clientY;

            aura.style.left = `${targetX}px`;
            aura.style.top = `${targetY}px`;

            orb.style.left = `${targetX}px`;
            orb.style.top = `${targetY}px`;

            if (!initialized) {
                dots.forEach(dot => {
                    dot.x = targetX;
                    dot.y = targetY;

                    dot.el.style.left = `${targetX}px`;
                    dot.el.style.top = `${targetY}px`;
                });

                initialized = true;
            }

            if (animationFrame === null) {
                animationFrame = requestAnimationFrame(animateTrail);
            }
        });

        document.addEventListener("pointerdown", () => {
            orb.animate(
                [
                    {
                        transform: "translate(-50%, -50%) scale(1)"
                    },
                    {
                        transform: "translate(-50%, -50%) scale(.55)"
                    },
                    {
                        transform: "translate(-50%, -50%) scale(1)"
                    }
                ],
                { duration: 240 }
            );
        });
    }

    // ==========================================
    // INITIALIZE APPLICATION
    // ==========================================

    function initialize() {
        document.querySelectorAll(".method-select-card").forEach(card => {
            card.addEventListener("click", () => {
                chooseAlgorithm(card.dataset.algorithm);
            });
        });

        if ($("quantum")) {
            restrictToNumbers($("quantum"));
        }

        if ($("addProcess")) {
            $("addProcess").addEventListener("click", () => {
                addProcess({
                    at: 0,
                    bt: 5,
                    priority: 1
                });
            });
        }

        if ($("runSimulation")) {
            $("runSimulation").addEventListener(
                "click",
                runSimulation
            );
        }

        if ($("clearSimulation")) {
            $("clearSimulation").addEventListener(
                "click",
                clearInputs
            );
        }

        if ($("resetSimulation")) {
            $("resetSimulation").addEventListener(
                "click",
                reset
            );
        }

        document.querySelectorAll("[data-result-algorithm]").forEach(button => {
            button.addEventListener("click", () => {
                switchResultsMethod(button.dataset.resultAlgorithm);
            });
        });

        setupNavigation();
        setupEffects();
        reset();
        updateResultsSwitcher();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize);
    } else {
        initialize();
    }

})();
