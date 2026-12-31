"""Secure Firebase Admin SDK initialization and ID token verification."""
from __future__ import annotations

from dataclasses import dataclass
import json
import os
from pathlib import Path
import threading

import firebase_admin
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials
from firebase_admin.exceptions import FirebaseError


class FirebaseConfigError(Exception):
    """Raised when Firebase Admin SDK credentials or configuration are invalid."""


class FirebaseAuthError(Exception):
    """Raised when a Firebase ID token is missing, malformed, expired, or invalid."""


@dataclass(frozen=True)
class FirebaseUser:
    """Verified identity extracted from a Firebase ID token."""

    uid: str
    email: str | None = None
    email_verified: bool = False
    name: str | None = None
    sign_in_provider: str | None = None


_INIT_LOCK = threading.Lock()
_BACKEND_ROOT = Path(__file__).resolve().parents[2]


def _resolve_service_account_path(raw_path: str) -> Path:
    candidate = Path(raw_path).expanduser()
    if candidate.is_file():
        return candidate
    if not candidate.is_absolute():
        backend_relative = _BACKEND_ROOT / candidate
        if backend_relative.is_file():
            return backend_relative
    raise FirebaseConfigError("Firebase service account file was not found.")


def _build_credentials() -> tuple[credentials.Base, dict[str, str]]:
    project_id = (os.getenv("FIREBASE_PROJECT_ID") or "").strip()
    options: dict[str, str] = {"projectId": project_id} if project_id else {}

    creds_json = (os.getenv("FIREBASE_CREDENTIALS_JSON") or "").strip()
    if creds_json:
        try:
            payload = json.loads(creds_json)
        except json.JSONDecodeError as exc:
            raise FirebaseConfigError("FIREBASE_CREDENTIALS_JSON is not valid JSON.") from exc
        if not isinstance(payload, dict) or not payload.get("project_id"):
            raise FirebaseConfigError("FIREBASE_CREDENTIALS_JSON is missing required service account fields.")
        if not options and isinstance(payload.get("project_id"), str):
            options["projectId"] = payload["project_id"]
        try:
            return credentials.Certificate(payload), options
        except Exception as exc:
            raise FirebaseConfigError("Failed to load Firebase service account credentials.") from exc

    sa_path = (
        (os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH") or "").strip()
        or (os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or "").strip()
    )
    if sa_path:
        resolved = _resolve_service_account_path(sa_path)
        try:
            return credentials.Certificate(str(resolved)), options
        except Exception as exc:
            raise FirebaseConfigError("Failed to load Firebase service account file.") from exc

    if project_id:
        try:
            return credentials.ApplicationDefault(), options
        except Exception as exc:
            raise FirebaseConfigError("Firebase Application Default Credentials are not available.") from exc

    raise FirebaseConfigError(
        "Firebase Admin is not configured. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_CREDENTIALS_JSON."
    )


def get_firebase_app() -> firebase_admin.App:
    """Return the singleton Firebase Admin app, initializing it safely on first use."""
    if firebase_admin._apps:
        try:
            return firebase_admin.get_app()
        except ValueError:
            return next(iter(firebase_admin._apps.values()))

    with _INIT_LOCK:
        if firebase_admin._apps:
            try:
                return firebase_admin.get_app()
            except ValueError:
                return next(iter(firebase_admin._apps.values()))

        cred, options = _build_credentials()
        try:
            return firebase_admin.initialize_app(cred, options=options or None)
        except ValueError:
            return firebase_admin.get_app()
        except Exception as exc:
            raise FirebaseConfigError("Unable to initialize Firebase Admin SDK.") from exc


def verify_firebase_id_token(id_token: str) -> FirebaseUser:
    """Verify a Firebase ID token and extract UID, email, and verification status."""
    token = (id_token or "").strip()
    if not token:
        raise FirebaseAuthError("Missing Firebase ID token.")

    app = get_firebase_app()
    try:
        decoded = firebase_auth.verify_id_token(token, app=app)
    except (
        firebase_auth.InvalidIdTokenError,
        firebase_auth.ExpiredIdTokenError,
        firebase_auth.RevokedIdTokenError,
        firebase_auth.UserDisabledError,
        firebase_auth.CertificateFetchError,
        FirebaseError,
        ValueError,
    ) as exc:
        raise FirebaseAuthError("Invalid or expired Firebase authentication token.") from exc

    if not isinstance(decoded, dict):
        raise FirebaseAuthError("Invalid Firebase token payload.")

    uid = str(decoded.get("uid") or decoded.get("sub") or "").strip()
    if not uid:
        raise FirebaseAuthError("Firebase token does not contain a user identifier.")

    raw_email = decoded.get("email")
    email = raw_email.strip().lower() if isinstance(raw_email, str) and raw_email.strip() else None

    raw_name = decoded.get("name")
    name = raw_name.strip() if isinstance(raw_name, str) and raw_name.strip() else None

    firebase_claim = decoded.get("firebase")
    sign_in_provider = None
    if isinstance(firebase_claim, dict):
        provider = firebase_claim.get("sign_in_provider")
        if isinstance(provider, str) and provider.strip():
            sign_in_provider = provider.strip()

    return FirebaseUser(
        uid=uid,
        email=email,
        email_verified=bool(decoded.get("email_verified", False)),
        name=name,
        sign_in_provider=sign_in_provider,
    )
