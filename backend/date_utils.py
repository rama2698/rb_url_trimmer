from datetime import datetime

def _ordinal_suffix(day: int) -> str:
    if 11 <= day % 100 <= 13:
        return "th"
    return {1: "st", 2: "nd", 3: "rd"}.get(day % 10, "th")


def format_readable_datetime(iso_str: str, needYearTime=True) -> str:
    dt = datetime.fromisoformat(iso_str)
    day_with_suffix = f"{dt.day}{_ordinal_suffix(dt.day)}"
    return f"{day_with_suffix} {dt:%b %Y, %H:%M}" if needYearTime else f"{day_with_suffix} {dt:%b}"
