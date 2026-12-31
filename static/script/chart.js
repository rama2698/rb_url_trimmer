(() => {
    const chartInstances = {};

    const GRID_STYLE = {
        color: "rgba(148, 163, 184, 0.12)",
        drawBorder: false,
    };

    const TOOLTIP_STYLE = {
        backgroundColor: "rgba(15, 23, 42, 0.96)",
        titleColor: "#f8fafc",
        bodyColor: "#e2e8f0",
        borderColor: "rgba(255, 255, 255, 0.14)",
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        displayColors: true,
    };

    function createAreaGradient(ctx, height = 180) {
        const grad = ctx.createLinearGradient(0, 0, 0, height);
        grad.addColorStop(0, "rgba(244, 63, 94, 0.36)");
        grad.addColorStop(1, "rgba(244, 63, 94, 0.0)");
        return grad;
    }

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    /**
     * Resolves a target element ID whether the caller passes a <canvas> ID
     * or a wrapper <div> ID. Optionally renders a header + info text above
     * a dedicated chart stage so re-renders never wipe the header.
     */
    function resolveTarget(targetId, instanceKey, options = {}) {
        if (!targetId || typeof Chart === "undefined") return null;

        const el = document.getElementById(targetId);
        if (!el) return null;

        const {
            header = "",
            info = "",
            headerClass = "text-sm font-semibold text-white text-left",
            infoClass = "text-xs text-slate-400 text-left",
            chartHeightClass = "h-48",
        } = options;

        let canvas = null;

        if (el.tagName === "CANVAS") {
            canvas = el;
        } else {
            const hasChrome = Boolean(header || info);
            let shell = el.querySelector(
                `[data-rb-chart-shell="${instanceKey}"]`,
            );
            let stage = el.querySelector(
                `[data-rb-chart-stage="${instanceKey}"]`,
            );

            if (!shell || !stage) {
                el.innerHTML = "";
                shell = document.createElement("div");
                shell.setAttribute("data-rb-chart-shell", instanceKey);
                shell.className = "flex flex-col h-full w-full gap-2.5";

                if (hasChrome) {
                    const metaRow = document.createElement("div");
                    metaRow.setAttribute("data-rb-chart-meta", instanceKey);
                    metaRow.className = "flex flex-col gap-0.5 shrink-0";
                    metaRow.innerHTML = `
                        ${header ? `<h3 class="${escapeHtml(headerClass)}">${escapeHtml(header)}</h3>` : ""}
                        ${info ? `<p class="${escapeHtml(infoClass)}">${escapeHtml(info)}</p>` : ""}
                    `;
                    shell.appendChild(metaRow);
                }

                stage = document.createElement("div");
                stage.setAttribute("data-rb-chart-stage", instanceKey);
                stage.className = `relative w-full flex-1 min-h-0 ${escapeHtml(chartHeightClass)}`;

                canvas = document.createElement("canvas");
                canvas.id = `rb-chart-canvas-${instanceKey}`;
                canvas.className = "w-full h-full block";
                stage.appendChild(canvas);

                shell.appendChild(stage);
                el.appendChild(shell);
            } else {
                const metaRow = shell.querySelector(
                    `[data-rb-chart-meta="${instanceKey}"]`,
                );
                if (hasChrome) {
                    const html = `
                        ${header ? `<h3 class="${escapeHtml(headerClass)}">${escapeHtml(header)}</h3>` : ""}
                        ${info ? `<p class="${escapeHtml(infoClass)}">${escapeHtml(info)}</p>` : ""}
                    `;
                    if (metaRow) {
                        metaRow.innerHTML = html;
                    } else {
                        const createdMeta = document.createElement("div");
                        createdMeta.setAttribute(
                            "data-rb-chart-meta",
                            instanceKey,
                        );
                        createdMeta.className =
                            "flex flex-col gap-0.5 shrink-0";
                        createdMeta.innerHTML = html;
                        shell.prepend(createdMeta);
                    }
                } else if (metaRow) {
                    metaRow.remove();
                }

                canvas = stage.querySelector("canvas");
                if (!canvas) {
                    canvas = document.createElement("canvas");
                    canvas.id = `rb-chart-canvas-${instanceKey}`;
                    canvas.className = "w-full h-full block";
                    stage.appendChild(canvas);
                }
            }
        }

        if (chartInstances[instanceKey]) {
            chartInstances[instanceKey].destroy();
            delete chartInstances[instanceKey];
        }

        return { canvas, key: instanceKey };
    }

    function destroyChartOnCanvas(canvas) {
        if (!canvas || typeof Chart === "undefined") return;

        const existing = Chart.getChart(canvas);
        if (existing) {
            existing.destroy();
        }
    }

    function mountChart(targetId, defaultKey, configOrFactory, options = {}) {
        const key =
            options.instanceKey || options.key || `${defaultKey}:${targetId}`;
        const resolved = resolveTarget(targetId, key, options);
        if (!resolved) return null;

        if (chartInstances[key]) {
            chartInstances[key].destroy();
            delete chartInstances[key];
        }

        destroyChartOnCanvas(resolved.canvas);

        Object.entries(chartInstances).forEach(([k, inst]) => {
            if (inst?.canvas === resolved.canvas) {
                inst.destroy();
                delete chartInstances[k];
            }
        });

        const ctx = resolved.canvas.getContext("2d");
        const config =
            typeof configOrFactory === "function"
                ? configOrFactory(ctx, resolved.canvas)
                : configOrFactory;

        const instance = new Chart(ctx, config);
        chartInstances[key] = instance;
        return instance;
    }

    function normalizeAnalytics(analytics = []) {
        const rows = Array.isArray(analytics) ? analytics : [];
        return {
            labels: rows.map((d) => String(d.label)),
            counts: rows.map((d) => Number(d.value) || 0),
            tones: rows.map((d) => d.tone || "muted"),
        };
    }

    /**
     * 1. Daily Bar Chart
     */
    function renderDailyBarChart(targetId, analytics = [], options = {}) {
        const { labels, counts, tones } = normalizeAnalytics(analytics);
        const colors = tones.map((tone) =>
            tone === "peak"
                ? "#f43f5e"
                : tone === "soft"
                  ? "#fb7185"
                  : "#475569",
        );

        return mountChart(
            targetId,
            options.instanceKey ?? "dailyBar",
            {
                type: "bar",
                data: {
                    labels,
                    datasets: [
                        {
                            label: options.label || "Clicks",
                            data: counts,
                            backgroundColor: colors,
                            borderRadius: 5,
                            maxBarThickness: options.maxBarThickness ?? 18,
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 250 },
                    plugins: {
                        legend: { display: false },
                        tooltip: TOOLTIP_STYLE,
                    },
                    scales: {
                        x: {
                            grid: { display: false },
                            ticks: {
                                color: "#94a3b8",
                                maxTicksLimit: 8,
                                font: { size: 10 },
                            },
                        },
                        y: {
                            beginAtZero: true,
                            grid: GRID_STYLE,
                            ticks: { color: "#94a3b8", font: { size: 10 } },
                        },
                    },
                },
            },
            options,
        );
    }

    /**
     * 2. Smooth Area Trend Chart
     */
    function renderAreaTrendChart(targetId, analytics = [], options = {}) {
        const { labels, counts } = normalizeAnalytics(analytics);
        const key =
            options.instanceKey || options.key || `areaTrend:${targetId}`;

        return mountChart(
            targetId,
            "areaTrend",
            (ctx, canvas) => {
                const height =
                    options.gradientHeight || canvas.clientHeight || 180;

                return {
                    type: "line",
                    data: {
                        labels,
                        datasets: [
                            {
                                label: options.label || "Click Trend",
                                data: counts,
                                borderColor: options.borderColor || "#f43f5e",
                                borderWidth: 2.5,
                                tension: 0.4,
                                fill: true,
                                backgroundColor: createAreaGradient(
                                    ctx,
                                    height,
                                ),
                                pointRadius: 0,
                                pointHoverRadius: 5,
                                pointHoverBackgroundColor: "#f43f5e",
                                pointHoverBorderColor: "#fff",
                                pointHoverBorderWidth: 1.5,
                            },
                        ],
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        animation: { duration: 250 },
                        interaction: { mode: "index", intersect: false },
                        plugins: {
                            legend: { display: false },
                            tooltip: TOOLTIP_STYLE,
                        },
                        scales: {
                            x: {
                                grid: { display: false },
                                ticks: {
                                    color: "#94a3b8",
                                    maxTicksLimit: 8,
                                    font: { size: 10 },
                                },
                            },
                            y: {
                                beginAtZero: true,
                                grid: GRID_STYLE,
                                ticks: { color: "#94a3b8", font: { size: 10 } },
                            },
                        },
                    },
                };
            },
            { ...options, instanceKey: key },
        );
    }

    /**
     * 3. Horizontal Bar Chart (Top Performing Links)
     */
    function renderTopLinksChart(targetId, links = [], options = {}) {
        const limit = options.limit ?? 5;
        const topRows = [...(Array.isArray(links) ? links : [])]
            .map((l) => ({
                code: `${l.short_code}`,
                clicks: Number(l.period_clicks_count ?? 0),
            }))
            .sort((a, b) => b.clicks - a.clicks)
            .slice(0, limit);

        return mountChart(
            targetId,
            options.instanceKey ?? "topLinks",
            {
                type: "bar",
                data: {
                    labels: topRows.map((r) => r.code),
                    datasets: [
                        {
                            label: options.label || "Clicks",
                            data: topRows.map((r) => r.clicks),
                            backgroundColor: [
                                "#f43f5e",
                                "#818cf8",
                                "#a855f7",
                                "#2dd4bf",
                                "#f59e0b",
                            ],
                            borderRadius: 6,
                            barThickness: 14,
                        },
                    ],
                },
                options: {
                    indexAxis: "y",
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 250 },
                    plugins: {
                        legend: { display: false },
                        tooltip: TOOLTIP_STYLE,
                    },
                    scales: {
                        x: {
                            beginAtZero: true,
                            grid: GRID_STYLE,
                            ticks: { color: "#94a3b8", font: { size: 10 } },
                        },
                        y: {
                            grid: { display: false },
                            ticks: { color: "#e2e8f0", font: { size: 11 } },
                        },
                    },
                },
            },
            options,
        );
    }

    /**
     * 4. Donut Chart (Active vs. Archived Links)
     */
    function renderLinkStatusChart(
        targetId,
        { activeCount = 0, archivedCount = 0, deletedCount = 0 } = {},
        options = {},
    ) {
        const active = Number(activeCount || 0);
        const archived = Number(archivedCount || 0);
        const deleted = Number(deletedCount || 0);
        const total = active + archived + deleted;

        const centerTotalPlugin = {
            id: "donutCenterTotal",
            afterDraw(chart) {
                const meta = chart.getDatasetMeta(0);
                if (!meta || !meta.data || !meta.data.length) return;

                const { x, y, innerRadius } = meta.data[0];
                const { ctx } = chart;

                ctx.save();
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";

                const countFontSize = Math.max(
                    14,
                    Math.min(24, Math.round(innerRadius * 0.48)),
                );
                ctx.font = `700 ${countFontSize}px system-ui, -apple-system, sans-serif`;
                ctx.fillStyle = "#ffffff";
                ctx.fillText(total.toLocaleString("en-IN"), x, y - 7);

                ctx.font = "500 11px system-ui, -apple-system, sans-serif";
                ctx.fillStyle = "#94a3b8";
                ctx.fillText(
                    options.centerLabel || "Total",
                    x,
                    y + countFontSize * 0.55,
                );
                ctx.restore();
            },
        };

        return mountChart(
            targetId,
            options.instanceKey ?? "linkStatus",
            {
                type: "doughnut",
                data: {
                    labels: ["Active", "Archived", "Deleted"],
                    datasets: [
                        {
                            data: [active, archived, deleted],
                            backgroundColor: ["#38bdf8", "#f59e0c", "#f43f5e"],
                            borderWidth: 0,
                            hoverOffset: 4,
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: "72%",
                    animation: { duration: 250 },
                    plugins: {
                        legend: {
                            position: options.legendPosition || "right",
                            labels: {
                                color: "#cbd5e1",
                                padding: 14,
                                boxWidth: 10,
                                font: { size: 11 },
                            },
                        },
                        tooltip: TOOLTIP_STYLE,
                    },
                },
                plugins: [centerTotalPlugin],
            },
            options,
        );
    }

    function destroyChart(instanceKey) {
        if (chartInstances[instanceKey]) {
            chartInstances[instanceKey].destroy();
            delete chartInstances[instanceKey];
        }
    }

    window.renderDailyBarChart = renderDailyBarChart;
    window.renderAreaTrendChart = renderAreaTrendChart;
    window.renderTopLinksChart = renderTopLinksChart;
    window.renderLinkStatusChart = renderLinkStatusChart;
    window.destroyChart = destroyChart;
})();

const renderAnalyticsChart = async (btnEle, days = 7) => {
    try {
        const apiResponse = await apiRequest("/api/users/analytics", {
            params: { days: days },
        });
        const data = apiResponse.response ?? null;
        console.log(data);
        if (data) {
            const activeBtnEle = document.querySelector(
                ".rb-analytic-filter-active",
            );
            if (activeBtnEle) {
                activeBtnEle.classList.remove("rb-analytic-filter-active");
            }
            btnEle.classList.add("rb-analytic-filter-active");

            const clicksEle = document.getElementById(
                "rb-analytics-link-clicks",
            );
            if (clicksEle) {
                clicksEle.innerHTML = `<i class="fa-solid fa-hand-pointer"></i> ${data.total_clicks_count}`;
            }
            const growthEle = document.getElementById(
                "rb-analytics-link-growth",
            );
            if (growthEle) {
                if (data.clicks_growth.growth > 0) {
                    growthEle.classList.remove(
                        "text-[#2ebd6e]",
                        "text-[#f43f5e]",
                        "text-[#72d6e5]",
                    );
                    growthEle.classList.add("text-[#2ebd6e]");
                } else if (data.clicks_growth.growth < 0) {
                    growthEle.classList.remove(
                        "text-[#2ebd6e]",
                        "text-[#f43f5e]",
                        "text-[#72d6e5]",
                    );
                    growthEle.classList.add("text-[#f43f5e]");
                } else {
                    growthEle.classList.remove(
                        "text-[#2ebd6e]",
                        "text-[#f43f5e]",
                        "text-[#72d6e5]",
                    );
                    growthEle.classList.add("text-[#72d6e5]");
                }
                growthEle.innerHTML =
                    data.clicks_growth.growth > 0
                        ? `<i class="fa-solid fa-arrow-trend-up"></i> ${data.clicks_growth.growth}%`
                        : data.clicks_growth.growth < 0
                          ? `<i class="fa-solid fa-arrow-trend-down"></i> ${data.clicks_growth.growth}%`
                          : `${data.clicks_growth.growth}`;
            }

            window.renderDailyBarChart(
                "rb-profile-analytics-chart-daily-bar",
                data.impressions,
                {
                    instanceKey: "rb-profile-analytics-bar-graph",
                    header: `Daily Clicks`,
                    info: "",
                },
            );
            window.renderAreaTrendChart(
                "rb-profile-analytics-chart-area-trend",
                data.impressions,
                {
                    instanceKey: "rb-profile-analytics-area-trend",
                    header: `Click Trends`,
                    info: "Smoothed daily trend across active redirects.",
                },
            );

            window.renderTopLinksChart(
                "rb-profile-analytics-chart-top-links",
                data.top_links,
                {
                    instanceKey: "rb-profile-analytics-top-links",
                    header: "Top Links",
                    info: "Ranked by total clicks in the current window.",
                    limit: 5,
                },
            );

            window.renderLinkStatusChart(
                "rb-profile-analytics-chart-link-status",
                {
                    activeCount: data.created_links_count,
                    archivedCount: data.archived_links_count,
                    deletedCount: data.deleted_links_count,
                },
                {
                    instanceKey: "rb-profile-analytics-link-status",
                    header: "Link Status",
                    info: "Active vs archived vs deleted",
                },
            );
        }
    } catch (e) {
        console.log(`Error fetching analytics data - ${e}`);
        showNotification(e.message, "error", 3000);
    }
};
