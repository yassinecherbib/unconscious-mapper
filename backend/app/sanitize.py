"""
Output sanitization for AI-generated content.
Strips dangerous content before returning to the user.
"""
import re
from typing import Any


def sanitize_analysis_result(result: dict[str, Any]) -> dict[str, Any]:
    """Sanitize AI analysis output before storing to DB or returning to client."""
    sanitized = {}
    for key, value in result.items():
        if isinstance(value, str):
            # Strip any HTML/script tags that might have been injected
            value = re.sub(r'<script[^>]*>.*?</script>', '', value, flags=re.DOTALL | re.IGNORECASE)
            value = re.sub(r'<[^>]*>', '', value)
            # Limit string length to prevent abuse
            value = value[:10000]
        elif isinstance(value, list):
            value = [sanitize_analysis_result(item) if isinstance(item, dict) else item for item in value]
        elif isinstance(value, dict):
            value = sanitize_analysis_result(value)
        sanitized[key] = value
    return sanitized


def sanitize_text(text: str, max_length: int = 10000) -> str:
    """Sanitize a plain text string."""
    text = re.sub(r'<script[^>]*>.*?</script>', '', text, flags=re.DOTALL | re.IGNORECASE)
    text = text[:max_length]
    return text
