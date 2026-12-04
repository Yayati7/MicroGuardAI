"""Per-stack guidance injected into the remediation prompt. Extension point for new frameworks."""
from __future__ import annotations

from app.schemas.common import TechStack

_PROFILES = {
    "spring boot": (
        "Target Spring Boot (Java). Prefer Spring Security's SecurityFilterChain bean style (no WebSecurityConfigurerAdapter), "
        "application.yml/.properties for configuration, constructor injection, Maven coordinates with versions managed by the "
        "Spring Boot BOM (omit versions where managed). Use jakarta.* imports for Boot 3.x."),
    "node": "Target Node.js/Express with JavaScript or TypeScript; prefer well-known middleware (helmet, express-rate-limit, jsonwebtoken/jose).",
    "django": "Target Django; prefer built-in settings (SECURE_*), django-rest-framework permissions/throttling.",
    "fastapi": "Target FastAPI; prefer dependencies for auth, pydantic validation, slowapi/limiter-style throttling.",
}
FIRST_CLASS = {"spring boot", "java", "yaml"}


def profile_for(ts: TechStack | None) -> tuple[str, bool]:
    """Returns (guidance text, first_class_support)."""
    fw = (ts.backend_framework or "").lower() if ts else ""
    lang = (ts.language or "").lower() if ts else ""
    for key, text in _PROFILES.items():
        if key in fw:
            return text, key == "spring boot"
    if "java" in lang or not (fw or lang):
        return _PROFILES["spring boot"], True  # project default stack
    return (f"Target stack: framework={fw or 'unspecified'}, language={lang or 'unspecified'}. "
            "Support for this stack is best-effort: keep the example idiomatic and clearly mark assumptions."), False
