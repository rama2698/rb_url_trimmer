import json
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

# ====================================
# GET API Request
# ====================================
def fetch_json_url(
    url: str,
    cookie_header: str | None = None,
    params: dict | None = None,
    timeout: int = 5,
) -> dict:
    """Common helper to fetch JSON from a given URL (internal with cookies or external)."""
    target_url = url
    if params:
        clean_params = {k: v for k, v in params.items() if v is not None and v != ""}
        if clean_params:
            sep = "&" if "?" in target_url else "?"
            target_url = f"{target_url}{sep}{urlencode(clean_params)}"

    headers = {"Accept": "application/json"}
    if cookie_header:
        headers["Cookie"] = cookie_header

    req = Request(target_url, headers=headers, method="GET")

    try:
        with urlopen(req, timeout=timeout) as resp:
            raw_body = resp.read().decode("utf-8")
            return json.loads(raw_body) if raw_body else {}
    except HTTPError as exc:
        try:
            err_body = exc.read().decode("utf-8")
            parsed = json.loads(err_body) if err_body else {}
            if isinstance(parsed, dict):
                parsed.setdefault("errorMessage", f"HTTP {exc.code}")
                return parsed
            return {
                "errorCode": exc.code,
                "errorTitle": "API Request Failed.",
                "errorMessage": exc.message
            }
        except Exception:
            return {
                "errorCode": exc.code,
                "errorTitle": "API Request Failed.",
                "errorMessage": exc.message
            }
    except (URLError, TimeoutError, json.JSONDecodeError) as e:
        return {
            "errorCode": 500,
            "errorTitle": "API Request Failed.",
            "errorMessage": e.__str__(),
        }