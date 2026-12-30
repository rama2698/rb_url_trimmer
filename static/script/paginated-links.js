/*
=====================================
get localstorage key
=====================================
*/
function getLinksPageStorageKey() {
    return `rb_links_page_number`;
}

/*
=====================================
get saved page number
=====================================
*/
function getSavedLinksPage() {
    try {
        const raw = localStorage.getItem(getLinksPageStorageKey());
        const parsed = Number(raw);
        return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
    } catch {
        return 1;
    }
}

/*
=====================================
save opened page
=====================================
*/
function saveLinksPage(page) {
    try {
        const normalized = Math.max(1, Number(page) || 1);
        localStorage.setItem(getLinksPageStorageKey(), String(normalized));
    } catch (e) {
        console.info(e);
    }
}

/*
=====================================
build link detail url
=====================================
*/
function buildLinkDetailUrl(link, username) {
    if (link?.detail_url) return link.detail_url;
    const code = encodeURIComponent(link?.short_code || "");
    if (username) {
        return `/dashboard/${encodeURIComponent(username)}/links/${code}/`;
    }
    return `/links/${code}/`;
}

/*
=====================================
fetch paginated data
render links and pagination
=====================================
*/
async function loadPaginatedLinks({ username, page, pageSize = 10 }) {
    const requestedPage = page ?? getSavedLinksPage(username);

    const data = await apiRequest("/api/links/get/user-links", {
        params: { page: requestedPage, pageSize },
    });
    if (data.errorMessage) {
        showNotification(
            data.errorTitle ?? "Error",
            data.errorMessage,
            "error",
            4000,
        );
        return;
    }
    const pagination = data.response.pagination || {
        page: requestedPage,
        total_pages: 1,
    };
    const actualPage = Math.max(1, Number(pagination.page || requestedPage));
    saveLinksPage(actualPage);

    const linksCountEle = document.getElementById("rb-user-links-count");
    if (linksCountEle) {
        linksCountEle.innerHTML = `(${data.response.pagination.totalItems})`;
    }
    window.renderLinksIntoContainer(
        "rb-links-container",
        data.response.links || [],
        username,
        { page: actualPage, pageSize },
    );
    window.renderPaginationControls(
        "rb-links-pagination",
        { ...pagination, page: actualPage },
        (nextPage) => {
            saveLinksPage(nextPage);
            loadPaginatedLinks({
                username,
                page: nextPage,
                pageSize,
            });
        },
    );
}

/*
=====================================
Handles bfcache / browser back-button restores from the link detail page
=====================================
*/
window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    const container = document.getElementById("rb-links-container");
    const username =
        container?.dataset?.username || window.rbDashboardUsername || "";
    if (!container) return;

    const savedPage = getSavedLinksPage(username);
    loadPaginatedLinks({ username, page: savedPage });
});

/*
=====================================
Handles link status change
direct API
=====================================
*/
async function handleActiveArchiveLinkState(
    btnEle,
    shortCode,
    toActive,
    fallbackMethod = null,
) {
    try {
        const dialogEle = document.getElementById("confirmDialog");
        dialogEle.close();
        toggleBtnState(btnEle, "disable");
        const payload = {
            shortCode: shortCode,
            toActive: toActive,
        };
        const response = await apiRequest(
            API_CONFIG.LINK.TOGGLE_ACTIVE_ARCHIVE_STATE,
            {
                method: "POST",
                body: JSON.stringify(payload),
            },
        );

        if (response.errorMessage) {
            showNotification(
                response.errorTitle ?? "Error",
                response.errorMessage,
                "error",
                4000,
            );
            return;
        }
        showNotification(
            response.successTitle ?? "Success",
            response.successMessage,
            "success",
            4000,
        );
        if (fallbackMethod) {
            fallbackMethod();
        }
    } catch (error) {
        console.error(`[Error in handleActiveArchiveLinkState] - ${error}`);
        showNotification("", error.message, "error", 4000);
    } finally {
        toggleBtnState(
            btnEle,
            "active",
            `fa-solid ${toActive ? "fa-circle-check" : "fa-ban"}`,
        );
    }
}

/*
=====================================
Handles link status change
via dialog box
=====================================
*/
async function handleConfirmActiveArchiveLinkState(
    btnEle,
    shortCode,
    originalUrl,
    toActive,
    fallbackMethod = null,
) {
    try {
        const dialogEle = document.getElementById("confirmDialog");

        const dialogIconEle = document.getElementById("rb-popup-icon");
        const dialogTitleEle = document.getElementById("rb-popup-title");
        const dialogMsgEle = document.getElementById("rb-popup-message");
        const dialogConfirmBtnEle = document.getElementById(
            "rb-popup-confirm-btn",
        );

        const iconClass = toActive
            ? '<i class="fa-solid fa-circle-check"></i>'
            : '<i class="fa-solid fa-ban"></i>';
        dialogIconEle.innerHTML = iconClass;

        const title = toActive ? "Confirm Activate?" : "Confirm Archive?";
        dialogTitleEle.innerHTML = title;

        dialogMsgEle.innerHTML = `Are you sure you want to ${toActive ? "Activate" : "Archive"} <b class="text-[#f43f5e]">${shortCode}</b>!<br/>${originalUrl}`;

        function fallback() {
            setTimeout(() => {
                window.location.reload();
            }, 1000);
        }
        dialogConfirmBtnEle.onclick = () =>
            handleActiveArchiveLinkState(
                btnEle,
                shortCode,
                toActive,
                fallbackMethod ?? fallback,
            );

        dialogEle.showModal();
    } catch (error) {
        console.error(
            `[Error in handleConfirmActiveArchiveLinkState] - ${error}`,
        );
        showNotification("Error", error.message, "error", 4000);
    }
}

/*
=====================================
Handles link delete
direct API
=====================================
*/
async function handleDeleteLink(btnEle, shortCode, fallbackMethod = null) {
    try {
        const dialogEle = document.getElementById("confirmDialog");
        dialogEle.close();
        toggleBtnState(btnEle, "disable");
        const data = await apiRequest("/api/links/delete/", {
            method: "POST",
            body: { shortCode: shortCode },
        });

        if (data.errorMessage) {
            showNotification(
                data.errorTitle ?? "",
                data.errorMessage,
                "error",
                2000,
            );
        } else {
            showNotification(
                data.successTitle ?? "",
                data.successMessage,
                "success",
                4000,
            );
            if (fallbackMethod) {
                fallbackMethod();
            }
        }
    } catch (error) {
        console.log(error);
        showNotification("Error", error.message, "error", 4000);
    } finally {
        toggleBtnState(btnEle, "disable", "fa-solid fa-trash");
    }
}

/*
=====================================
Handles link delete
via confirm popup
=====================================
*/
function handleConfirmDeleteLink(
    btnEle,
    shortCode,
    originalUrl = "",
    fallbackMethod = null,
) {
    try {
        const dialogEle = document.getElementById("confirmDialog");
        const dialogIconEle = document.getElementById("rb-popup-icon");
        const dialogTitleEle = document.getElementById("rb-popup-title");
        const dialogMsgEle = document.getElementById("rb-popup-message");
        const dialogConfirmBtnEle = document.getElementById(
            "rb-popup-confirm-btn",
        );

        dialogIconEle.innerHTML = ' <i class="fa-solid fa-trash"></i>';
        dialogTitleEle.innerHTML = "Confirm Delete?";
        dialogMsgEle.innerHTML = `Are you sure you want to delete <b class="text-[#f43f5e]">${shortCode}</b>!<br/>${originalUrl}`;
        dialogConfirmBtnEle.onclick = () =>
            handleDeleteLink(btnEle, shortCode, fallbackMethod);

        dialogEle.showModal();
    } catch (error) {
        console.log(error);
        showNotification(error.message, "error", 2000);
    }
}

/*
=====================================
Handles link delete
trigger point
=====================================
*/
async function handleDeleteAction(btn, fallbackMethod = null) {
    try {
        const shortCode = btn.dataset.shortCode;
        const originalUrl = btn.dataset.originalUrl;

        function fallback() {
            setTimeout(() => {
                window.location.reload();
            }, 2000);
        }

        handleConfirmDeleteLink(
            btn,
            shortCode,
            originalUrl,
            fallbackMethod ?? fallback,
        );
    } catch (error) {
        console.log(`[Error in handleDeleteAction] - ${error.message}`);
        showNotification("Error", error.message, "error", 4000);
    }
}

(() => {
    const ACTION_BTN_STYLE_FILL = [
        "--btn-font-size: 11px",
        "--btn-border-radius: 6px",
        "--btn-padding: 5px",
        "--btn-bg-color: #393939",
        "--btn-text-color: #cbd5e1",
        "--btn-hover-border: 1px solid rgba(245, 158, 11, 0.25)",
        "--btn-hover-bg-color: #393939",
        "--btn-hover-text-color: #cbd5e1",
        "--btn-hover-scale: 1.1",
        "--btn-active-bg-color: #393939",
        "--btn-active-text-color: #cbd5e1",
    ].join("; ");

    let currentListState = {
        containerId: "rb-links-container",
        username: "",
        page: 1,
        pageSize: 10,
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
        md = true,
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
                style="${ACTION_BTN_STYLE_FILL}"
                data-action="${escapeHtml(action)}"
                ${attrStr}
            >
                <i class="fa-solid ${escapeHtml(iconClass)}"></i>${labelHtml}
            </button>
        `;
    }

    function viewLinkHtml({
        detailUrl,
        label = "",
        extraClass = "",
        md = true,
    }) {
        const labelHtml = label ? ` ${escapeHtml(label)}` : "";
        return `
            <a
                href="${escapeHtml(detailUrl)}"
                class="rb-button-container ${extraClass}"
                style="${ACTION_BTN_STYLE_FILL}"
                data-action="view-details"
                title="View link details"
            >
                <i class="fa-solid fa-arrow-up-right-from-square"></i>${labelHtml}
            </a>
        `;
    }

    function buildLinkCardElement(link, username) {
        const card = document.createElement("div");
        card.className =
            "w-full rb-bg-glass rb-border rounded p-3 items-center gap-3";
        card.dataset.shortCode = link.short_code;

        const shortUrl = escapeHtml(link.short_url);
        const originalUrl = escapeHtml(link.original_url);
        const detailUrl = buildLinkDetailUrl(link, username);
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
            "original-url": link.original_url,
            "to-active": String(nextToActive),
        };

        const desktopActions = [
            actionBtnHtml({
                iconClass: "fa-copy",
                label: "Copy",
                action: "copy",
                extraClass: "text-[10px]",
                attrs: { "copy-text": link.short_url },
            }),
            actionBtnHtml({
                iconClass: archiveIcon,
                label: archiveLabel,
                action: "toggle-archive",
                attrs: commonAttrs,
            }),
            actionBtnHtml({
                iconClass: "fa-trash",
                label: "Delete",
                action: "delete",
                attrs: commonAttrs,
                extraClass: "text-rose-400 hover:text-rose-300",
            }),
            viewLinkHtml({ detailUrl, label: "View" }),
        ].join("");

        const badgeHtml = statusBadgeHtml(isActive);

        card.innerHTML = `
            <div class="w-full">
                <div class="flex md:items-center flex-col md:flex-row">
                    <div class="flex-1">
                        <a class="text-[#f43f5e] break-all" href="${shortUrl}" target="_blank" rel="noopener noreferrer">${shortUrl}</a>
                        <div class="mt-[8px] flex flex-wrap gap-[15px]" data-role="mobile-badges">
                            ${badgeHtml}
                            ${clicksBadgeHtml(totalClicks)}
                        </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-3 mt-4 md:mt-0">
                        ${desktopActions}
                    </div>
                </div>
                <div class="rb-border-t mt-4 pt-4">
                    <div class="w-full text-[#a6a6a7] truncate" title="${originalUrl}">${originalUrl}</div>
                </div>
            </div>
        `;

        return card;
    }

    async function handleActiveArchiveAction(btn) {
        const shortCode = btn.dataset.shortCode;
        const originalUrl = btn.dataset.originalUrl;
        const toActive = btn.dataset.toActive === "true";
        if (!shortCode) {
            showNotification("", "No short code found.", "error", 4000);
            return;
        }
        function fallbackMethod() {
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
        }
        handleConfirmActiveArchiveLinkState(
            btn,
            shortCode,
            originalUrl,
            toActive,
            fallbackMethod,
        );
    }

    function bindContainerActions(container) {
        if (container.dataset.rbActionsBound === "true") return;
        container.dataset.rbActionsBound = "true";

        container.addEventListener("click", async (event) => {
            const viewLink = event.target.closest(
                '[data-action="view-details"]',
            );
            if (viewLink && container.contains(viewLink)) {
                saveLinksPage(currentListState.page);
                return;
            }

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
                handleActiveArchiveAction(btn);
            } else if (action === "delete") {
                handleDeleteAction(btn);
            }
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

        const nextPage = Math.max(
            1,
            Number(meta.page ?? currentListState.page ?? 1),
        );
        const nextPageSize = Number(
            meta.pageSize ?? currentListState.pageSize ?? 10,
        );

        currentListState = {
            containerId,
            username,
            page: nextPage,
            pageSize: nextPageSize,
            links: Array.isArray(links) ? links : [],
        };

        container.dataset.username = username || "";
        saveLinksPage(nextPage);
        bindContainerActions(container);

        container.innerHTML = "";
        if (currentListState.links.length === 0) {
            container.innerHTML = `<div class="text-xs text-[#a6a6a7] py-3">No links to display.</div>`;
            return;
        }

        const fragment = document.createDocumentFragment();
        currentListState.links.forEach((link) => {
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

        const page = Math.max(1, Number(pagination.page || 1));
        const totalPages = Math.max(
            1,
            Number(pagination.total_pages || pagination.totalPages || 1),
        );
        const hasPrev =
            pagination.has_previous ?? pagination.hasPrev ?? page > 1;
        const hasNext =
            pagination.has_next ?? pagination.hasNext ?? page < totalPages;

        el.innerHTML = `
            <div class="flex items-center gap-3">
                <button type="button" data-page="${page - 1}" ${hasPrev ? "" : "disabled"} class="cursor-pointer px-3 py-1 rounded border border-white/15 bg-slate-900/70 text-slate-200 disabled:opacity-40">
                    Prev
                </button>
                <span class="text-xs text-slate-300 tabular-nums">
                    Page ${page} of ${totalPages}
                </span>
                <button type="button" data-page="${page + 1}" ${hasNext ? "" : "disabled"} class="cursor-pointer px-3 py-1 rounded border border-white/15 bg-slate-900/70 text-slate-200 disabled:opacity-40">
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
    window.getSavedLinksPage = getSavedLinksPage;
})();
