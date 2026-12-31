const API_CONFIGS = {
    login: "/api/login/",
    register: "/api/register/",
    logout: "/api/logout/",
};

async function postAuth(url, payload) {
    const res = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": getCookie("csrftoken") || "",
        },
        body: JSON.stringify(payload),
    });

    let data = {};
    try {
        data = await res.json();
        console.log(data);
    } catch (_) {
        // Non-JSON response fallback
    }

    return { ok: res.ok, status: res.status, data };
}

/**
 * Logs in a user via api
 * @param {string} username
 * @param {string} password
 */
async function loginUser(username, password) {
    return postAuth(API_CONFIGS.login, {
        username: username.trim(),
        password,
    });
}

/**
 * Registers a new user via api
 * @param {string} username
 * @param {string} password
 * @param {string} [email]
 */
async function registerUser(username, password, email = "") {
    const payload = {
        username: username.trim(),
        password,
    };
    if (email.trim()) {
        payload.email = email.trim();
    }
    return postAuth(API_CONFIGS.register, payload);
}

/**
 * Logs out the current user via /api/logout/ and redirects
 * @param {string} [redirectTo='/']
 */
async function logoutUser(redirectTo = "/") {
    await postAuth(API_CONFIGS.logout, {});
    window.location.href = redirectTo;
}

const MIN_AUTH_LENGTH = 8;

function getPreviousUrl(fallback = "/") {
    const params = new URLSearchParams(window.location.search);
    const nextParam = params.get("next") || params.get("returnUrl");

    // Allow only relative same-origin paths to prevent open redirects
    if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
        return nextParam;
    }

    if (document.referrer) {
        try {
            const referrerUrl = new URL(document.referrer);
            const currentUrl = new URL(window.location.href);
            if (
                referrerUrl.origin === currentUrl.origin &&
                referrerUrl.pathname !== currentUrl.pathname
            ) {
                return `${referrerUrl.pathname}${referrerUrl.search}${referrerUrl.hash}`;
            }
        } catch (_) {
            // Ignore malformed referrer URLs
        }
    }

    return fallback;
}

const USER_LOGIN_VALIDATORS = {
    username: {
        required: true,
        minLength: 8,
        maxLength: 9,
    },
    password: {
        required: true,
        minLength: 8,
        maxLength: 9,
    },
};
function getValuesFromFormEle(formEl) {
    const formData = new FormData(formEl);
    const values = Object.fromEntries(formData.entries());

    // Optional: trim string values
    return Object.fromEntries(
        Object.entries(values).map(([key, val]) => [
            key,
            typeof val === "string" ? val.trim() : val,
        ]),
    );
}
const USER_LOGIN_INPUTS_IDS = ["rb-login-username", "rb-login-password"];
const handleUserLogin = async (event, formEle) => {
    event.preventDefault();

    const targetForm = formEle || event.currentTarget;
    const formData = getValuesFromFormEle(targetForm);
    console.log(formData);

    const username = (formData.username ?? "").trim();
    const password = formData.password ?? "";
    const errors = validateFields(
        { username, password },
        USER_LOGIN_VALIDATORS,
    );
    if (!errors.isValid) {
        const errorMessages = Object.values(errors.errors);
        showNotification(errorMessages, "success", 3000);
        return;
    }

    const loginResponse = await loginUser(username, password);

    if (!loginResponse?.ok) {
        const errorMsg = Array.isArray(loginResponse?.data?.error)
            ? loginResponse.data.error.join(" ")
            : loginResponse?.data?.error || "Invalid credentials.";
        alert(errorMsg);
        return;
    }

    window.location.href = getPreviousUrl("/");
};

const USER_REGISTRATION_INPUT_IDS = [
    "rb-register-first-name",
    "rb-register-last-name",
    "rb-register-username",
    "rb-register-email",
    "rb-register-password",
    "rb-register-confirm-password",
];
const getFormValues = (inputIds) => {
    const values = [];
    inputIds.forEach((id) => {
        values.push((document.getElementById(id)?.value ?? "").trim());
    });
    return values;
};
const handleUserRegistration = async (event, formEle) => {
    event.preventDefault();

    const targetForm = formEle || event.currentTarget;
    const formData = getValuesFromFormEle(targetForm);
    console.log(formData);
    return;

    const [firstName, lastName, username, email, password, confirmPassword] =
        getFormValues(USER_REGISTRATION_INPUT_IDS);
    console.log(firstName, password);
    const payload = {
        firstName,
        lastName,
        username,
        email,
        password,
    };
    const response = await postAuth(API_CONFIGS.register, payload);
    console.log(response);
    window.location.href = getPreviousUrl("/");
};

const handleUserLogout = async () => {
    await logoutUser();
};

function isSafeHttpUrl(rawUrl) {
    try {
        const parsed = new URL(rawUrl);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch (_) {
        return false;
    }
}

async function handleFrontendRedirect(shortCode) {
    console.log("redirect");
    const statusEl = document.getElementById("rb-redirect-status");

    if (!shortCode) {
        if (statusEl) statusEl.textContent = "Invalid short link.";
        showNotification("Invalid short link.", "error");
        return;
    }

    try {
        const response = await fetch(
            `/api/links/${encodeURIComponent(shortCode)}/resolve/`,
            {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "X-CSRFToken": getCookie("csrftoken"),
                },
            },
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.original_url) {
            const msg = data.error || "Unable to redirect this link.";
            if (statusEl) statusEl.textContent = msg;
            showNotification(msg, "error");
            return;
        }

        if (!isSafeHttpUrl(data.original_url)) {
            if (statusEl)
                statusEl.textContent = "Blocked unsafe redirect destination.";
            showNotification("Blocked unsafe redirect destination.", "error");
            return;
        }

        // replace() avoids adding the intermediate redirect page to browser history
        window.location.replace(data.original_url);
    } catch (_) {
        const msg = "Network error while verifying link.";
        if (statusEl) statusEl.textContent = msg;
        showNotification(msg, "error");
    }
}
