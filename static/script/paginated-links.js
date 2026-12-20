async function loadPaginatedLinks({ username, page = 1, pageSize = 10 }) {
    const data = await apiRequest("/api/links/get/user-links", {
        params: { page, pageSize },
    });

    const pagination = data.pagination || { page, total_pages: 1 };

    window.renderLinksIntoContainer(
        "rb-links-container",
        data.links || [],
        username,
        { page, pageSize },
    );
    window.renderPaginationControls(
        "rb-links-pagination",
        pagination,
        (nextPage) =>
            loadPaginatedLinks({
                username,
                page: nextPage,
                pageSize,
            }),
    );
}

(() => {
    const ACTION_BTN_STYLE = [
        "--btn-font-size: 12px",
        "--btn-border-radius: 6px",
        "--btn-padding: 5px",
        "--btn-bg-color: transparent",
        "--btn-text-color: #cbd5e1",
        "--btn-hover-border: 1px solid rgba(245, 158, 11, 0.25)",
        "--btn-hover-bg-color: transparent",
        "--btn-hover-text-color: #cbd5e1",
        "--btn-hover-scale: 1.1",
        "--btn-active-bg-color: transparent",
        "--btn-active-text-color: #cbd5e1",
    ].join("; ");

    let currentListState = {
        containerId: "rb-links-container",
        username: "",
        page: 1,
        pageSize: 10,
        openShortCode: null,
        links: [],
    };

    function getBadgeStyle(color) {
        return [
            "--var-card-padding: 2px 5px",
            `--var-card-color: ${color}`,
            `--var-card-border: 1px solid ${color}`,
            "--var-card-border-radius: 30px",
            `--var-card-bg-color: ${color}`,
            "--var-card-shadow-color-1: transparent",
            "--var-card-shadow-color-2: transparent",
        ].join("; ");
    }

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function statusBadgeHtml(isActive) {
        const label = isActive ? "ACTIVE" : "ARCHIVE";
        const color = isActive ? "#2ebd6e" : "#ff637e";
        return `
            <div
                class="rb-feature-card text-[10px] font-bold w-[60px] text-center"
                style="${getBadgeStyle(color)}"
            >
                ${label}
            </div>
        `;
    }

    function clicksBadgeHtml(totalClicks) {
        return `
            <div
                class="rb-feature-card text-[10px] font-bold text-center"
                style="${getBadgeStyle("#43bcff")}"
            >
                ${totalClicks} Total Clicks
            </div>
        `;
    }

    function actionBtnHtml({
        iconClass,
        label = "",
        action = "",
        attrs = {},
        extraClass = "",
    }) {
        const attrStr = Object.entries(attrs)
            .filter(([, v]) => v !== undefined && v !== null)
            .map(([k, v]) => `data-${k}="${escapeHtml(v)}"`)
            .join(" ");
        const labelHtml = label ? ` ${escapeHtml(label)}` : "";

        return `
            <button
                type="button"
                class="rb-button-container ${extraClass}"
                style="${ACTION_BTN_STYLE}"
                data-action="${escapeHtml(action)}"
                ${attrStr}
            >
                <i class="fa-solid ${escapeHtml(iconClass)}"></i>${labelHtml}
            </button>
        `;
    }

    function buildDetailsDrawerHtml(link) {
        const shortCode = escapeHtml(link.short_code);

        return `
        <div
            data-details-panel="${shortCode}"
            data-expanded="false"
            style="display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 300ms ease, opacity 250ms ease;"
        >
            <div style="overflow: hidden; min-height: 0;">
                <div class="mt-3 pt-3 border-t border-white/10 text-xs text-slate-300 flex flex-col gap-3">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        <div
                            id="rb-link-bar-${shortCode}"
                            class="rb-bg-glass rb-border rounded-lg p-3"
                        ></div>
                        <div
                            id="rb-link-wave-${shortCode}"
                            class="rb-bg-glass rb-border rounded-lg p-3"
                        ></div>
                    </div>
                </div>
            </div>
        </div>
    `;
    }

    function buildLinkCardElement(link) {
        const card = document.createElement("div");
        card.className =
            "w-full rb-bg-glass rb-border rounded p-3 items-center gap-3";
        card.dataset.shortCode = link.short_code;

        const shortCode = escapeHtml(link.short_code);
        const shortUrl = escapeHtml(link.short_url);
        const originalUrl = escapeHtml(link.original_url);
        const isActive = Boolean(link.is_active);
        const nextToActive = !isActive;
        const archiveIcon = isActive ? "fa-ban" : "fa-circle-check";
        const archiveLabel = isActive ? "Archive" : "Activate";
        const totalClicks = Number(link.total_clicks ?? 0).toLocaleString(
            "en-IN",
        );

        const commonAttrs = {
            "short-code": link.short_code,
            "short-url": link.short_url,
            "to-active": String(nextToActive),
        };

        const desktopActions = [
            actionBtnHtml({
                iconClass: "fa-copy",
                action: "copy",
                attrs: { "copy-text": link.short_url },
            }),
            actionBtnHtml({
                iconClass: "fa-qrcode",
                action: "qr",
                attrs: { "short-code": link.short_code },
            }),
            actionBtnHtml({
                iconClass: archiveIcon,
                action: "toggle-archive",
                attrs: commonAttrs,
            }),
            actionBtnHtml({
                iconClass: "fa-angle-down",
                action: "toggle-details",
                attrs: { "short-code": link.short_code },
                extraClass: "rb-details-chevron",
            }),
        ].join("");

        const mobileActions = [
            actionBtnHtml({
                iconClass: "fa-copy",
                label: "Copy",
                action: "copy",
                attrs: { "copy-text": link.short_url },
            }),
            actionBtnHtml({
                iconClass: "fa-qrcode",
                label: "QR",
                action: "qr",
                attrs: { "short-code": link.short_code },
            }),
            actionBtnHtml({
                iconClass: archiveIcon,
                label: archiveLabel,
                action: "toggle-archive",
                attrs: commonAttrs,
            }),
        ].join("");

        const badgeHtml = statusBadgeHtml(isActive);

        card.innerHTML = `
            <!-- Desktop View -->
            <div class="w-full hidden md:flex gap-3 items-center">
                <div class="flex-1 min-w-0">
                    <div class="w-full flex flex-col gap-[2px]">
                        <a class="text-[#f43f5e] truncate" href="${shortUrl}" target="_blank" rel="noopener noreferrer">${shortUrl}</a>
                        <span class="text-[#a6a6a7] break-all">${originalUrl}</span>
                    </div>
                </div>
                <div class="w-[90px] text-right text-[#43bcff] tabular-nums">
                    ${totalClicks} Clicks
                </div>
                <div data-role="status-badge">
                    ${badgeHtml}
                </div>
                <div class="flex items-center gap-2">
                    ${desktopActions}
                </div>
            </div>

            <!-- Mobile View -->
            <div class="w-full flex items-center gap-4 block md:hidden">
                <div class="flex-1 min-w-0">
                    <div class="flex flex-col gap-[3px]">
                        <div class="text-[#f43f5e]">${shortCode}</div>
                        <div class="text-[#a6a6a7] break-all">${originalUrl}</div>
                    </div>
                    <div class="mt-[8px] flex gap-[15px]" data-role="mobile-badges">
                        ${badgeHtml}
                        ${clicksBadgeHtml(totalClicks)}
                    </div>
                    <div class="mt-[20px] w-full flex items-center justify-left gap-4">
                        ${mobileActions}
                    </div>
                </div>
                <div>
                    ${actionBtnHtml({
                        iconClass: "fa-angle-down",
                        action: "toggle-details",
                        attrs: { "short-code": link.short_code },
                        extraClass: "rb-details-chevron",
                    })}
                </div>
            </div>

            ${buildDetailsDrawerHtml(link)}
        `;

        return card;
    }

    async function handleArchiveAction(btn, card) {
        const shortCode = btn.dataset.shortCode;
        const toActive = btn.dataset.toActive === "true";
        if (!shortCode) return;

        const actionBtns = card.querySelectorAll(
            '[data-action="toggle-archive"]',
        );
        actionBtns.forEach((el) => {
            el.disabled = true;
        });

        try {
            if (typeof window.toggleLinkState === "function") {
                await window.toggleLinkState(btn, shortCode, toActive);
            } else {
                await apiRequest("/api/links/toggle-state/", {
                    method: "POST",
                    body: { shortCode, toActive },
                });
            }

            // Update local state & re-render current page (or refresh dashboard if present)
            currentListState.links = currentListState.links.map((item) =>
                item.short_code === shortCode
                    ? { ...item, is_active: toActive }
                    : item,
            );

            renderLinksIntoContainer(
                currentListState.containerId,
                currentListState.links,
                currentListState.username,
                {
                    page: currentListState.page,
                    pageSize: currentListState.pageSize,
                },
            );

            if (typeof window.refreshDashboard === "function") {
                window.refreshDashboard();
            }
        } catch (err) {
            console.error("Failed to toggle link state:", err);
        } finally {
            actionBtns.forEach((el) => {
                el.disabled = false;
            });
        }
    }

    function setPanelExpanded(card, panel, expanded) {
        if (!panel) return;

        panel.dataset.expanded = expanded ? "true" : "false";
        panel.style.gridTemplateRows = expanded ? "1fr" : "0fr";
        panel.style.opacity = expanded ? "1" : "0";

        card?.querySelectorAll(".rb-details-chevron i").forEach((icon) => {
            icon.style.transition = "transform 250ms ease";
            icon.style.transform = expanded ? "rotate(180deg)" : "rotate(0deg)";
        });
    }

    function collapseOtherCards(container, activeShortCode) {
        if (!container) return;

        container.querySelectorAll("[data-short-code]").forEach((otherCard) => {
            const otherCode = otherCard.dataset.shortCode;
            if (otherCode === activeShortCode) return;

            const otherPanel = otherCard.querySelector("[data-details-panel]");
            if (otherPanel && otherPanel.dataset.expanded === "true") {
                setPanelExpanded(otherCard, otherPanel, false);
            }
        });
    }

    function handleToggleDetails(btn, card) {
        const shortCode = btn?.dataset?.shortCode || card?.dataset?.shortCode;
        const container = card?.parentElement;
        const panel =
            card?.querySelector("[data-details-panel]") ||
            (shortCode
                ? document.querySelector(
                      `[data-details-panel="${CSS.escape(shortCode)}"]`,
                  )
                : null);

        if (!panel) return;

        const isOpening = panel.dataset.expanded !== "true";

        if (isOpening) {
            collapseOtherCards(container, shortCode);
            currentListState.openShortCode = shortCode;
        } else if (currentListState.openShortCode === shortCode) {
            currentListState.openShortCode = null;
        }

        setPanelExpanded(card, panel, isOpening);

        if (isOpening && panel.dataset.chartsLoaded !== "true") {
            const link = currentListState.links.find(
                (item) => item.short_code === shortCode,
            );
            const analytics = link?.analytics_30d || link?.analytics || [];

            const barTargetId = `rb-link-bar-${shortCode}`;
            const waveTargetId = `rb-link-wave-${shortCode}`;

            if (typeof window.renderDailyBarChart === "function") {
                window.renderDailyBarChart(barTargetId, analytics, {
                    header: "Daily Clicks",
                    info: "Click volume per day.",
                    chartHeightClass: "h-40",
                    instanceKey: `link-bar-${shortCode}`,
                });
            }

            if (typeof window.renderAreaTrendChart === "function") {
                window.renderAreaTrendChart(waveTargetId, analytics, {
                    header: "Click Trend",
                    info: "Smooth wave trend over time.",
                    chartHeightClass: "h-40",
                    instanceKey: `link-wave-${shortCode}`,
                });
            }

            panel.dataset.chartsLoaded = "true";
        }
    }

    function bindContainerActions(container) {
        if (container.dataset.rbActionsBound === "true") return;
        container.dataset.rbActionsBound = "true";

        container.addEventListener("click", async (event) => {
            const btn = event.target.closest("[data-action]");
            if (!btn || !container.contains(btn)) return;

            const card = btn.closest("[data-short-code]");
            if (!card) return;

            const action = btn.dataset.action;

            if (action === "copy") {
                const text = btn.dataset.copyText || "";
                if (typeof window.copyToClipboard === "function") {
                    await window.copyToClipboard(text, btn);
                }
            } else if (action === "toggle-archive") {
                await handleArchiveAction(btn, card);
            } else if (action === "toggle-details") {
                handleToggleDetails(btn, card);
            }
            // "qr" intentionally left as a no-op for now
        });
    }

    function renderLinksIntoContainer(
        containerId,
        links = [],
        username = "",
        meta = {},
    ) {
        const container = document.getElementById(containerId);
        if (!container) return;

        currentListState = {
            containerId,
            username,
            page: meta.page ?? currentListState.page,
            pageSize: meta.pageSize ?? currentListState.pageSize,
            links: Array.isArray(links) ? links : [],
        };

        bindContainerActions(container);

        container.innerHTML = "";
        if (currentListState.links.length === 0) {
            container.innerHTML = `<div class="text-xs text-[#a6a6a7] py-3">No links to display.</div>`;
            return;
        }

        const fragment = document.createDocumentFragment();
        currentListState.links.forEach((link) => {
            fragment.appendChild(buildLinkCardElement(link));
        });
        container.appendChild(fragment);
    }

    function renderPaginationControls(
        containerId,
        pagination = {},
        onPageChange,
    ) {
        const el = document.getElementById(containerId);
        if (!el) return;

        const page = Number(pagination.page || 1);
        const totalPages = Number(
            pagination.total_pages || pagination.totalPages || 1,
        );
        const hasPrev =
            pagination.has_previous ?? pagination.hasPrev ?? page > 1;
        const hasNext =
            pagination.has_next ?? pagination.hasNext ?? page < totalPages;

        el.innerHTML = `
            <div class="flex items-center gap-2">
                <button type="button" data-page="${page - 1}" ${hasPrev ? "" : "disabled"} class="px-3 py-1 rounded border border-white/15 bg-slate-900/70 text-slate-200 disabled:opacity-40">
                    Prev
                </button>
                <button type="button" data-page="${page + 1}" ${hasNext ? "" : "disabled"} class="px-3 py-1 rounded border border-white/15 bg-slate-900/70 text-slate-200 disabled:opacity-40">
                    Next
                </button>
            </div>
        `;

        el.querySelectorAll("button[data-page]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const targetPage = Number(btn.dataset.page);
                if (
                    !btn.disabled &&
                    targetPage >= 1 &&
                    typeof onPageChange === "function"
                ) {
                    onPageChange(targetPage);
                }
            });
        });
    }

    window.renderLinksIntoContainer = renderLinksIntoContainer;
    window.renderPaginationControls = renderPaginationControls;
})();
