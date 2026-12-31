// =====================================================
// Helper Functions
// =====================================================
const API_CONFIG = {
    AUTH: {
        LOGIN: "/api/login/",
        REGISTRATION: "/api/register/",
        LOGOUT: "/api/logout/",
    },
    LINK: {
        CREATE: "/api/links/create/",
        TOGGLE_ACTIVE_ARCHIVE_STATE: "/api/links/archive-trimmed-url/",
        ALL_USER_LINKS: "/api/links/get/user-links/all/",
    },
};

/**
 * get cookies by name
 * @param {string} name - cookie name
 */
function getCookie(name) {
    const match = document.cookie.match(
        new RegExp("(^| )" + name + "=([^;]+)"),
    );
    return match ? decodeURIComponent(match[2]) : null;
}

/*
 * method to check url is safe
 */
function isSafeHttpUrl(rawUrl) {
    try {
        const parsed = new URL(rawUrl);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch (_) {
        return false;
    }
}

function getValuesFromFormEle(formEle) {
    const formData = new FormData(formEle);
    const values = Object.fromEntries(formData.entries());

    // Optional: trim string values
    return Object.fromEntries(
        Object.entries(values).map(([key, val]) => [
            key,
            typeof val === "string" ? val.trim() : val,
        ]),
    );
}

/*
method to close dialog box
*/
function closeConfirmModal() {
    const dialogEle = document.getElementById("confirmDialog");
    if (dialogEle) {
        dialogEle.close();
    }
}

/**
 * common method for api request
 * @param {string} url - api url
 * @params {} options - request options
 */
async function apiRequest(url, options = {}) {
    const {
        method = "GET",
        body = null,
        params = null,
        headers = {},
        signal = null,
    } = options;

    let targetUrl = url;
    if (params && typeof params === "object") {
        const searchParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "") {
                searchParams.set(key, String(value));
            }
        });
        const queryString = searchParams.toString();
        if (queryString) {
            targetUrl += targetUrl.includes("?")
                ? `&${queryString}`
                : `?${queryString}`;
        }
    }

    const upperMethod = method.toUpperCase();
    const requestHeaders = {
        Accept: "application/json",
        ...headers,
    };

    if (upperMethod !== "GET" && upperMethod !== "HEAD") {
        const csrfToken = getCookie("csrftoken");
        if (csrfToken && !requestHeaders["X-CSRFToken"]) {
            requestHeaders["X-CSRFToken"] = csrfToken;
        }
    }

    const config = {
        method: upperMethod,
        credentials: "same-origin",
        headers: requestHeaders,
        signal,
    };

    if (body !== null && body !== undefined) {
        config.body = typeof body === "string" ? body : JSON.stringify(body);
        if (!requestHeaders["Content-Type"]) {
            requestHeaders["Content-Type"] = "application/json";
        }
    }

    const response = await fetch(targetUrl, config);

    let data = null;
    try {
        data = await response.json();
    } catch {
        data = null;
    }

    if (!response.ok) {
        const error = new Error(
            data?.errorMessage ||
                data?.error ||
                `Request failed with status ${response.status}`,
        );
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
}

/**
 * toggle button state
 * @param {string} btnId - button id name
 * @param {"active" | "disable"} type
 * @param {string} [iconClassName=fa-solid fa-circle-notch fa-spin]
 */
function toggleBtnState(
    btn,
    type,
    iconClassName = "fa-solid fa-circle-notch fa-spin",
) {
    const btnEle = typeof btn === "string" ? document.getElementById(btn) : btn;
    const iconClassEle = btnEle.getElementsByTagName("i");
    if (iconClassEle) {
        iconClassEle[0].className = iconClassName;
    }
    if (btnEle) {
        switch (type) {
            case "active":
                btnEle.disabled = false;
                break;
            case "disable":
                btnEle.disabled = true;
                break;
            default:
                console.log("Invalid Operation Type");
                break;
        }
    }
}

/**
 * redirect page
 */
function redirectPage(redirectUrl) {
    window.location.href = redirectUrl;
}

/**
 * redirect to user links
 */
function redirectToUserLink(redirectUrl) {
    paginatedKey = getLinksPageStorageKey();
    localStorage.removeItem(paginatedKey);
    redirectPage(redirectUrl);
}

/**
 * Method to copy text
 */
async function copyToClipboard(text) {
    try {
        const value = String(text ?? "");
        if (!value) return false;

        let copied = false;

        if (navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(value);
                copied = true;
            } catch {
                copied = false;
            }
        }
        if (!copied) {
            showNotification("", "Failed to copy!", "error", 2000);
        } else {
            showNotification("", "Copied", "success", 2000);
        }
    } catch (error) {
        showNotification("Error", error.message, "error", 5000);
    }
}

// =====================================================

/**
 * Validates a values object against a field rules schema.
 *
 * @param {Record<string, any>} values - e.g. { first_name: "jasb", last_name: "ahsbdk" }
 * @param {Record<string, Object>} schema - e.g. { first_name: { label: "First name", required: true, minLength: 8, maxLength: 10, regex: /^[a-zA-Z]+$/ } }
 * @returns {{ isValid: boolean, errors: Record<string, string>, firstError: string | null }}
 */
function validateFields(values = {}, schema = {}) {
    const errors = {};

    for (const [field, rules = {}] of Object.entries(schema)) {
        const label = rules.label || field.replaceAll("_", " ");
        const rawValue = values[field];
        const strValue = rawValue == null ? "" : String(rawValue);
        const trimmedValue = strValue.trim();

        // 1. Required check
        if (rules.required && trimmedValue.length === 0) {
            errors[field] = rules.requiredMessage || `${label} is required.`;
            continue;
        }

        // Skip length/format checks if optional and empty
        if (!rules.required && trimmedValue.length === 0) {
            continue;
        }

        const valueToCheck = rules.trim === false ? strValue : trimmedValue;

        // 2. Min length check
        if (
            typeof rules.minLength === "number" &&
            valueToCheck.length < rules.minLength
        ) {
            errors[field] =
                rules.minLengthMessage ||
                `${label} must be at least ${rules.minLength} characters.`;
            continue;
        }

        // 3. Max length check
        if (
            typeof rules.maxLength === "number" &&
            valueToCheck.length > rules.maxLength
        ) {
            errors[field] =
                rules.maxLengthMessage ||
                `${label} must be at most ${rules.maxLength} characters.`;
            continue;
        }

        // 4. Regex check (clone non-global regex safely to avoid lastIndex state bugs)
        if (rules.regex instanceof RegExp) {
            const flags = rules.regex.flags.replace("g", "");
            const pattern = new RegExp(rules.regex.source, flags);
            if (!pattern.test(valueToCheck)) {
                errors[field] = rules.regexMessage || `Enter a valid ${label}.`;
                continue;
            }
        }

        // 5. Custom validator function: (value, allValues) => string | boolean | null
        if (typeof rules.validate === "function") {
            const customResult = rules.validate(valueToCheck, values);
            if (typeof customResult === "string" && customResult.trim()) {
                errors[field] = customResult;
                continue;
            }
            if (customResult === false) {
                errors[field] = rules.validateMessage || `${label} is invalid.`;
                continue;
            }
        }
    }

    const errorMessages = Object.values(errors);
    return {
        isValid: errorMessages.length === 0,
        errors,
        firstError: errorMessages[0] || null,
    };
}

// =====================================================
// Notification
// =====================================================
let notificationTimer = null;

/**
 * Hide notification
 */
function hideNotification() {
    const wrapper = document.getElementById("rb-notification-wrapper");
    if (!wrapper) return;
    clearTimeout(notificationTimer);
    notificationTimer = null;
    wrapper.classList.add("hidden");
}

/**
 * Displays a floating notification banner.
 * @param {string | string[]} message - Single message string or array of messages
 * @param {"success" | "info" | "warning" | "error"} [notificationType="success"]
 * @param {number} [durationMs=4000] - Auto-dismiss delay in ms (0 = keep open until closed)
 */
function showNotification(
    title = "",
    message = [],
    notificationType = "success",
    durationMs = 4000,
) {
    const notificationWrapperEle = document.getElementById(
        "rb-notification-wrapper",
    );
    const notificationCardEle = document.getElementById("rb-notification-card");
    const notificationIconEle = document.getElementById("rb-notification-icon");
    const notificationTitleEle = document.getElementById(
        "rb-notification-title",
    );
    const notificationMsgEle = document.getElementById(
        "rb-notification-message",
    );
    if (
        !notificationWrapperEle ||
        !notificationCardEle ||
        !notificationIconEle ||
        !notificationTitleEle ||
        !notificationMsgEle
    )
        return;
    const messages = (Array.isArray(message) ? message : [message])
        .map((item) => (item == null ? "" : String(item).trim()))
        .filter(Boolean);

    if (messages.length === 0 && !title) {
        console.log("[NOTIFICATION} - No Title or Message to Show.");
        hideNotification();
        return;
    }

    notificationTitleEle.innerText = title;
    notificationMsgEle.innerHTML = "";
    for (const msg of messages) {
        const p = document.createElement("p");
        p.textContent = msg;
        notificationMsgEle.appendChild(p);
    }

    notificationCardEle.classList.remove(
        "rb-notify-success",
        "rb-notify-error",
        "rb-notify-warning",
        "rb-notify-info",
    );
    switch (notificationType) {
        case "success":
            notificationIconEle.innerHTML = `<i class="fa-solid fa-circle-check"></i>`;
            notificationCardEle.classList.add("rb-notify-success");
            break;
        case "error":
            notificationIconEle.innerHTML = `<i class="fa-solid fa-circle-xmark"></i>`;
            notificationCardEle.classList.add("rb-notify-error");
            break;
        case "warning":
            notificationIconEle.innerHTML = `<i class="fa-solid fa-circle-exclamation"></i>`;
            notificationCardEle.classList.add("rb-notify-warning");
            break;
        default:
            notificationIconEle.innerHTML = `<i class="fa-solid fa-circle-info"></i>`;
            notificationCardEle.classList.add("rb-notify-info");
            break;
    }

    notificationWrapperEle.classList.remove("hidden");
    clearTimeout(notificationTimer);
    if (durationMs > 0) {
        notificationTimer = setTimeout(hideNotification, durationMs);
    }
}

/**
 * handle show notification either success or erro
 * @param messageObj - messageObj either errorMessage/successMessage
 */
function handleShowNotification(messageObj) {
    if (messageObj.errorMessage) {
        showNotification(
            messageObj.errorTitle,
            messageObj.errorMessage.split(";"),
            "error",
            5000,
        );
    } else {
        showNotification(
            messageObj.successTitle,
            messageObj.successMessage,
            "success",
            5000,
        );
    }
}
// =====================================================

// =====================================================
// Trim Url Functions
// =====================================================

// validation object
const TRIM_URL_VALIDATORS = {
    url: {
        label: "URL",
        required: true,
        regex: /^https:\/\/(?:www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b(?:[-a-zA-Z0-9()@:%_\+.~#?&//=]*)$/,
    },
};
// btn object
const TRIM_URL_SUBMIT_BTN = {
    ID: "rb-trim-url-btn-submit",
    ICON_CLASS: "fa-solid fa-scissors",
    LOADING_ICON_CLASS: "fa-solid fa-circle-notch fa-spin",
};

/**
 * trim url creation method
 * @params Event
 * @params Form Element
 */
async function handleTrimUrlSubmit(event, formEle) {
    try {
        event.preventDefault();
        toggleBtnState(
            TRIM_URL_SUBMIT_BTN.ID,
            "disable",
            TRIM_URL_SUBMIT_BTN.LOADING_ICON_CLASS,
        );
        const targetForm = formEle || event.currentTarget;
        const formData = getValuesFromFormEle(targetForm);

        const payload = {
            url: formData.url ?? "",
        };

        const errors = validateFields(payload, TRIM_URL_VALIDATORS);
        if (!errors.isValid) {
            const errorMessages = Object.values(errors.errors);
            showNotification("Form Errors", errorMessages, "error", 5000);
            return;
        }

        const response = await fetch(API_CONFIG.LINK.CREATE, {
            method: "POST",
            credentials: "same-origin",
            headers: {
                "X-CSRFToken": getCookie("csrftoken"),
            },
            body: JSON.stringify(payload),
        });
        const parsedResponse = await response.json();
        handleShowNotification(parsedResponse);

        if (parsedResponse.response.link) {
            const trimUrlEle = document.getElementById("rb-trim-url-output");
            const trimUrlBtnGrpEle = document.getElementById(
                "rb-trim-url-btn-group",
            );
            if (trimUrlEle) {
                trimUrlEle.innerText = parsedResponse.response.link.short_url;
            }
            if (trimUrlBtnGrpEle) {
                trimUrlBtnGrpEle.classList.remove("hidden");
                trimUrlBtnGrpEle.classList.add("flex");
                const buttonsGroupEles =
                    trimUrlBtnGrpEle.getElementsByTagName("div");
                if (buttonsGroupEles.length) {
                    buttonsGroupEles[0].onclick = () => {
                        toggleBtnState(buttonsGroupEles[0], "disable");
                        copyToClipboard(parsedResponse.response.link.short_url);
                        toggleBtnState(
                            buttonsGroupEles[0],
                            "active",
                            "fa-solid fa-copy",
                        );
                    };
                    buttonsGroupEles[2].onclick = () => {
                        redirectPage(
                            `/dashboard/dev_user/links/${parsedResponse.response.link.short_code}`,
                        );
                    };
                }
            }
        }
    } catch (error) {
        console.log(`[Error in handleTrimUrlSubmit] - ${error}`);
        showNotification("Internal Error", error.message, "error", 5000);
    } finally {
        toggleBtnState(
            TRIM_URL_SUBMIT_BTN.ID,
            "active",
            TRIM_URL_SUBMIT_BTN.ICON_CLASS,
        );
    }
}

// =====================================================

// =====================================================
// export csv
// =====================================================
function escapeCsvCell(value) {
    const str = String(value ?? "");
    // Prevent CSV formula injection in Excel/Sheets
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
}

function buildLinksCsv(links = []) {
    const headers = [
        "Short Code",
        "Short URL",
        "Original URL",
        "Total Clicks",
        "State",
        "Created At",
    ];

    const rows = links.map((link) => [
        link.short_code,
        link.short_url,
        link.original_url,
        link.clicks ?? 0,
        link.state,
        link.created_at ?? "",
    ]);

    return [headers, ...rows]
        .map((row) => row.map(escapeCsvCell).join(","))
        .join("\r\n");
}

function downloadCsv(csvText, filename = "trimmed-links.csv") {
    // UTF-8 BOM so Excel renders non-ASCII characters properly
    const blob = new Blob(["\uFEFF" + csvText], {
        type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportUserLinksCsv(btnEle, username = "links") {
    try {
        toggleBtnState(btnEle, "disable");
        const apiResponse = await apiRequest(API_CONFIG.LINK.ALL_USER_LINKS);
        if (apiResponse.errorMessage) {
            showNotification(
                apiResponse.errorTitle,
                apiResponse.errorMessage,
                "error",
                4000,
            );
            return;
        }
        const links = apiResponse.response.links ?? [];
        if (!links.length) {
            showNotification("No Links To Export.", "", "warning", 4000);
            return;
        }
        const csv = buildLinksCsv(links);
        const stamp = new Date().toISOString().slice(0, 10);
        downloadCsv(csv, `url-trimmer-${username}-links-${stamp}.csv`);
    } catch (error) {
        console.log(error);
    } finally {
        toggleBtnState(btnEle, "active", "fa-solid fa-download");
    }
}

// =====================================================

// =====================================================
// login and registration
// =====================================================
const ELEMENT_CONFIGS = {
    loginPage: {
        loginViewId: "rb-login-view",
        loginViewButtonId: "rb-login-view-btn",
        registerViewId: "rb-register-view",
        registerViewButtonId: "rb-register-view-btn",
        authViewBtnActiveClass: "rb-auth-view-btn-active",
    },
};

function toggleClass(element, checkClass = "", toAdd = false) {
    const elementDiv = document.querySelector(element);
    if (!elementDiv) {
        console.error(`No element found with name - ${element}`);
    } else {
        if (toAdd) {
            elementDiv.classList.add(checkClass);
        } else {
            elementDiv.classList.remove(checkClass);
        }
    }
}
function toggleLoginView(viewName) {
    switch (viewName) {
        case "login":
            // add hidden in register view
            toggleClass(
                `#${ELEMENT_CONFIGS.loginPage.registerViewId}`,
                "hidden",
                true,
            );
            // remove active class from register view button
            toggleClass(
                `#${ELEMENT_CONFIGS.loginPage.registerViewButtonId}`,
                ELEMENT_CONFIGS.loginPage.authViewBtnActiveClass,
            );
            // remove hidden from login view
            toggleClass(`#${ELEMENT_CONFIGS.loginPage.loginViewId}`, "hidden");
            // add active class to login view btn
            toggleClass(
                `#${ELEMENT_CONFIGS.loginPage.loginViewButtonId}`,
                ELEMENT_CONFIGS.loginPage.authViewBtnActiveClass,
                true,
            );
            break;
        case "register":
            // add hidden to login view
            toggleClass(
                `#${ELEMENT_CONFIGS.loginPage.loginViewId}`,
                "hidden",
                true,
            );
            // remove active class from login view btn
            toggleClass(
                `#${ELEMENT_CONFIGS.loginPage.loginViewButtonId}`,
                ELEMENT_CONFIGS.loginPage.authViewBtnActiveClass,
            );
            // remove hidden class for register view
            toggleClass(
                `#${ELEMENT_CONFIGS.loginPage.registerViewId}`,
                "hidden",
            );
            // add active class to register view btn
            toggleClass(
                `#${ELEMENT_CONFIGS.loginPage.registerViewButtonId}`,
                ELEMENT_CONFIGS.loginPage.authViewBtnActiveClass,
                true,
            );
            break;
    }
}
// =====================================================
