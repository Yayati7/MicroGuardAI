from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.services.llm import LLMNotConfigured, LLMOutputError, LLMUnavailable


def _j(status: int, error: str, detail: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": error, "detail": detail})


def install(app: FastAPI) -> None:
    @app.exception_handler(LLMNotConfigured)
    async def _nc(_: Request, e: LLMNotConfigured):
        return _j(503, "llm_not_configured", str(e))

    @app.exception_handler(LLMUnavailable)
    async def _un(_: Request, e: LLMUnavailable):
        return _j(502, "llm_unavailable", "The language model is temporarily unavailable.")

    @app.exception_handler(LLMOutputError)
    async def _out(_: Request, e: LLMOutputError):
        return _j(502, "llm_output_invalid", "The language model returned an unusable response.")
