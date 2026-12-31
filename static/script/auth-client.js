/**
 * Common method for authentication API calls
 */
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

    let response = {
        errorCode: 500,
        errorTitle: "JSON Parse Failed",
        errorMessage: "Failed to parse response.",
    };
    try {
        response = await res.json();
    } catch (error) {
        console.log(`[Error in API REQUEST] - ${error}`);
    }

    return response;
}

/**
 * get previous visited URL
 */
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

/**
 * User login form validator
 */
const USER_LOGIN_VALIDATORS = {
    username: {
        required: true,
        minLength: 7,
        maxLength: 10,
    },
    password: {
        required: true,
        minLength: 8,
        maxLength: 20,
    },
};
/**
 * User login via API and redirects
 */
const handleUserLogin = async (event, formEle) => {
    try {
        event.preventDefault();

        const targetForm = formEle || event.currentTarget;
        const formData = getValuesFromFormEle(targetForm);

        const payload = {
            username: formData.username.trim() ?? "",
            password: formData.password.trim() ?? "",
        };

        const errors = validateFields(payload, USER_LOGIN_VALIDATORS);
        if (!errors.isValid) {
            const errorMessages = Object.values(errors.errors);
            showNotification("Invalid Form", errorMessages, "success", 3000);
            return;
        }

        const apiResponse = await postAuth(API_CONFIG.AUTH.LOGIN, payload);
        if (apiResponse.errorMessage) {
            showNotification(
                apiResponse.errorTitle,
                apiResponse.errorMessage,
                "error",
                4000,
            );
            return;
        }

        showNotification(
            apiResponse.successTitle ?? "User Login",
            apiResponse.successMessage,
            "success",
            4000,
        );
        setTimeout(() => {
            window.location.href = getPreviousUrl("/");
        }, 2000);
    } catch (error) {
        showNotification("User Login", error.message, "error", 4000);
    }
};

/**
 * User registration form validator
 */
const USER_REGISTRATION_VALIDATORS = {
    firstName: {
        required: true,
        minLength: 1,
        maxLength: 50,
    },
    lastName: {
        required: true,
        minLength: 1,
        maxLength: 50,
    },
    username: {
        required: true,
        minLength: 6,
        maxLength: 10,
    },
    email: {
        required: true,
        minLength: 1,
        maxLength: 50,
    },
    password: {
        required: true,
        minLength: 8,
        maxLength: 20,
    },
};
/**
 * User registration via API and redirects
 */
const handleUserRegistration = async (event, formEle) => {
    try {
        event.preventDefault();

        const targetForm = formEle || event.currentTarget;
        const formData = getValuesFromFormEle(targetForm);

        const payload = {
            firstName: formData.firstName.trim() ?? "",
            lastName: formData.lastName.trim() ?? "",
            username: formData.username.trim() ?? "",
            email: formData.email.trim() ?? "",
            password: formData.password.trim() ?? "",
        };
        const errors = validateFields(payload, USER_REGISTRATION_VALIDATORS);
        if (!errors.isValid) {
            const errorMessages = Object.values(errors.errors);
            showNotification("Form Invalid", errorMessages, "error", 4000);
            return;
        }

        const apiResponse = await postAuth(
            API_CONFIG.AUTH.REGISTRATION,
            payload,
        );
        if (apiResponse.errorMessage) {
            showNotification(
                apiResponse.errorTitle,
                apiResponse.errorMessage,
                "error",
                4000,
            );
            return;
        }
        showNotification(
            apiResponse.successTitle ?? "User Registration",
            apiResponse.successMessage,
            "success",
            4000,
        );
        setTimeout(() => {
            window.location.href = getPreviousUrl("/");
        }, 2000);
    } catch (error) {
        showNotification("User Registration", error.message, "error", 4000);
    }
};

/**
 * Logs out the current user via API and redirects
 */
const handleUserLogout = async (redirectTo = "/") => {
    try {
        const apiResponse = await postAuth(API_CONFIG.AUTH.LOGOUT, {});
        if (apiResponse.errorMessage) {
            showNotification(
                apiResponse.errorTitle,
                apiResponse.errorMessage,
                "error",
                4000,
            );
        }

        showNotification(
            "User Logout",
            apiResponse.successMessage,
            "success",
            4000,
        );
        setTimeout(() => {
            window.location.href = redirectTo;
        }, 2000);
    } catch (error) {
        showNotification("Error", error.message, "error", 4000);
    }
};
