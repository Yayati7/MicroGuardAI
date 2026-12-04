from __future__ import annotations

import hmac

from fastapi import Depends, Header, HTTPException, Request

from app.container import Container


def get_container(request: Request) -> Container:
    return request.app.state.container


def require_internal_token(c: Container = Depends(get_container),
                           x_internal_token: str | None = Header(default=None)) -> None:
    """Service-to-service shared secret. If GENAI_INTERNAL_TOKEN is unset (local dev) the check is skipped."""
    expected = c.settings.internal_token
    if expected and not hmac.compare_digest(expected, x_internal_token or ""):
        raise HTTPException(status_code=401, detail={"error": "unauthorized", "detail": "invalid internal token"})
