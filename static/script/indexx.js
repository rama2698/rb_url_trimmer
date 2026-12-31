const ELEMENT_CONFIGS = {
    loginPage: {
        loginViewId: "rb-login-view",
        loginViewButtonId: "rb-login-view-btn",
        registerViewId: "rb-register-view",
        registerViewButtonId: "rb-register-view-btn",
        authViewBtnActiveClass: "rb-auth-view-btn-active",
    },
};

const toggleClass = (element, checkClass = "", toAdd = false) => {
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
};
const toggleLoginView = (viewName) => {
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
};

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

async function copyToClipboard(text, button) {
    button.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>';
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
        showNotification("Failed to copy!", "error", 2000);
    } else {
        showNotification("Copied", "success", 2000);
    }

    button.innerHTML = '<i class="fa-solid fa-copy"></i>';
}

const toggleLinkActiveState = async (btnEle, shortCode, toActive) => {
    try {
        btnEle.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>';
        const data = await apiRequest("/api/links/archive-trimmed-url", {
            method: "POST",
            body: { shortCode: shortCode, toActive: toActive },
        });

        if (data.errorMessage) {
            showNotification(data.errorMessage, "error", 2000);
        } else {
            showNotification(data.message, "success", 1800);
            setTimeout(() => {
                window.location.reload();
            }, 2000);
        }
    } catch (error) {
        console.log(error);
        showNotification(error.message, "error", 2000);
    } finally {
        btnEle.innerHTML = toActive
            ? '<i class="fa-solid fa-circle-check"></i>'
            : '<i class="fa-solid fa-ban"></i>';
    }
};

const handleDeleteLink = async (btnEle, shortCode) => {
    try {
        const dialogEle = document.getElementById("confirmDialog");
        dialogEle.close();
        btnEle.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>';
        const data = await apiRequest("/api/links/delete/", {
            method: "POST",
            body: { shortCode: shortCode },
        });

        if (data.errorMessage) {
            showNotification(data.errorMessage, "error", 2000);
        } else {
            showNotification(data.message, "success", 1800);
            setTimeout(() => {
                window.location.reload();
            }, 2000);
        }
    } catch (error) {
        console.log(error);
        showNotification(error.message, "error", 2000);
    } finally {
        btnEle.innerHTML = '<i class="fa-solid fa-trash"></i>';
    }
};

const confirmDeleteLink = async (btnEle, shortCode) => {
    try {
        const dialogIconEle = document.getElementById("rb-popup-icon");
        const dialogMsgEle = document.getElementById("rb-popup-message");
        const dialogConfirmBtnEle = document.getElementById(
            "rb-popup-confirm-btn",
        );

        dialogIconEle.innerHTML = ' <i class="fa-solid fa-trash"></i>';
        dialogMsgEle.innerHTML = `Are you sure you want to delete <b class="text-[#f43f5e]">${shortCode}</b>!<br/>htttp://asdbjkasn`;
        // dialogConfirmBtnEle.addEventListener('click', () => handleDeleteLink(btnEle, shortCode));
        dialogConfirmBtnEle.onclick = () => handleDeleteLink(btnEle, shortCode);
        const dialog = document.getElementById("confirmDialog");

        dialog.showModal();
        // document.getElementById("cancelBtn").onclick = () => dialog.close();
    } catch (error) {
        console.log(error);
        showNotification(error.message, "error", 2000);
    }
};

const closeConfirmModal = () => {
    const dialogEle = document.getElementById("confirmDialog");
    if (dialogEle) {
        dialogEle.close();
    }
};

document.addEventListener("DOMContentLoaded", () => {});
