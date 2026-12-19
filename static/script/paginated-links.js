async function loadPaginatedLinks({
    username,
    type = "all",
    page = 1,
    pageSize = 15,
}) {
    console.log("paginated links");
    const data = await apiRequest("/api/links/get/user-links", {
        params: { type, page, pageSize },
    });
    console.log(data);
    window.renderLinksIntoContainer(
        "rb-links-container",
        data.links || [],
        username,
    );
    window.renderPaginationControls(
        "rb-links-pagination",
        data.pagination || { page, total_pages: 1 },
        (nextPage) =>
            loadPaginatedLinks({
                username,
                type,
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

    function getBadgeStyle(color, fixedWidth = true) {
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

    function actionBtnHtml(iconClass, redirectUrl, label = "") {
        const safeUrl = escapeHtml(redirectUrl);
        const labelHtml = label ? ` ${label}` : "";
        return `
                <div
                    class="rb-button-container"
                    style="${ACTION_BTN_STYLE}"
                    onclick="redirectPage('${safeUrl}')"
                >
                    <i class="fa-solid ${iconClass}"></i>${labelHtml}
                </div>
            `;
    }

    function buildLinkCardElement(link, username) {
        const card = document.createElement("div");
        card.className =
            "w-full rb-bg-glass rb-border rounded p-3 items-center gap-3";

        const shortCode = escapeHtml(link.short_code);
        const originalUrl = escapeHtml(link.original_url);
        const totalClicks = Number(link.total_clicks ?? 0).toLocaleString(
            "en-IN",
        );
        const redirectUrl = `/dashboard/${encodeURIComponent(username)}/my-links`;

        const desktopActions = [
            actionBtnHtml("fa-copy", redirectUrl),
            actionBtnHtml("fa-qrcode", redirectUrl),
            actionBtnHtml("fa-ban", redirectUrl),
            actionBtnHtml("fa-angle-down", redirectUrl),
        ].join("");

        const mobileActions = [
            actionBtnHtml("fa-copy", redirectUrl, "Copy"),
            actionBtnHtml("fa-qrcode", redirectUrl, "QR"),
            actionBtnHtml("fa-ban", redirectUrl, "Archive"),
        ].join("");

        const badgeHtml = statusBadgeHtml(link.is_active);

        card.innerHTML = `
                <!-- Desktop View -->
                <div class="w-full hidden md:flex gap-3 items-center">
                    <div class="flex-1 min-w-0">
                        <div class="w-full flex flex-col gap-[2px]">
                            <span class="text-[#f43f5e]">${shortCode}</span>
                            <span class="text-[#a6a6a7] break-all">${originalUrl}</span>
                        </div>
                    </div>
                    <div class="w-[90px] text-right text-[#43bcff]">
                        ${totalClicks} Clicks
                    </div>
                    <div>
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
                        <div class="mt-[8px] flex gap-[15px]">
                            ${badgeHtml}
                            ${clicksBadgeHtml(totalClicks)}
                        </div>
                        <div class="mt-[20px] w-full flex items-center justify-left gap-4">
                            ${mobileActions}
                        </div>
                    </div>
                    <div>
                        ${actionBtnHtml("fa-angle-down", redirectUrl)}
                    </div>
                </div>
            `;

        return card;
    }

    function renderLinksIntoContainer(containerId, links = [], username = "") {
        const container = document.getElementById(containerId);
        if (!container) return;

        container.innerHTML = "";
        if (!Array.isArray(links) || links.length === 0) {
            container.innerHTML = `<div class="text-xs text-[#a6a6a7] py-3">No links to display.</div>`;
            return;
        }

        const fragment = document.createDocumentFragment();
        links.forEach((link) => {
            fragment.appendChild(buildLinkCardElement(link, username));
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
