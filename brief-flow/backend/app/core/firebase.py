"""Firebase Admin SDK configuration and ID token verification."""
from __future__ import annotations

import json
import os
from dataclasses import dataclass
from threading import Lock
from uuid import NAMESPACE_URL, UUID, uuid5

import firebase_admin
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials


class FirebaseAuthError(Exception):
    """Base error for Firebase authentication failures."""


class FirebaseNotConfiguredError(FirebaseAuthError):
    """Raised when Firebase Admin credentials/project are not configured."""


class InvalidFirebaseTokenError(FirebaseAuthError):
    """Raised when a Firebase ID token is missing, invalid, expired, or for another project."""


class EmailNotVerifiedError(FirebaseAuthError):
    """Raised when a verified token belongs to an unverified email account."""


@dataclass(frozen=True)
class FirebaseUser:
    uid: str
    email: str | None
    email_verified: bool
    display_name: str | None = None


_APP_LOCK = Lock()
_APP_NAME = "briefflow-firebase"


def _configured_project_id() -> str:
    return (os.getenv("FIREBASE_PROJECT_ID") or "").strip()


def _configured_service_account_path() -> str:
    return (os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH") or "").strip()


def _configured_credentials_json() -> str:
    return (os.getenv("FIREBASE_CREDENTIALS_JSON") or "").strip()


def _configured_adc_path() -> str:
    return (os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or "").strip()


def is_firebase_configured() -> bool:
    """Return True when Firebase Admin credentials or project configuration are present."""
    try:
        firebase_admin.get_app(_APP_NAME)
        return True
    except ValueError:
        pass
    return bool(
        _configured_service_account_path()
        or _configured_credentials_json()
        or _configured_adc_path()
        or _configured_project_id()
    )


def get_firebase_app() -> firebase_admin.App:
    """Return the lazily initialized Firebase Admin App."""
    with _APP_LOCK:
        try:
            return firebase_admin.get_app(_APP_NAME)
        except ValueError:
            pass

        project_id = _configured_project_id()
        sa_path = _configured_service_account_path()
        creds_json = _configured_credentials_json()
        adc_path = _configured_adc_path()
        options = {"projectId": project_id} if project_id else None

        try:
            if creds_json:
                cred_data = json.loads(creds_json)
                cred = credentials.Certificate(cred_data)
                return firebase_admin.initialize_app(cred, options=options, name=_APP_NAME)
            if sa_path:
                cred = credentials.Certificate(sa_path)
                return firebase_admin.initialize_app(cred, options=options, name=_APP_NAME)
            if adc_path or project_id:
                cred = credentials.ApplicationDefault()
                return firebase_admin.initialize_app(cred, options=options, name=_APP_NAME)
        except FirebaseNotConfiguredError:
            raise
        except Exception as exc:
            raise FirebaseNotConfiguredError("Firebase Admin could not be initialized.") from exc

        raise FirebaseNotConfiguredError("Firebase Admin is not configured.")


def verify_firebase_id_token(token: str) -> FirebaseUser:
    """Verify a Firebase ID token via Firebase Admin SDK and enforce email verification."""
    clean_token = token.strip()
    if not clean_token:
        raise InvalidFirebaseTokenError("Authentication token is required.")

    app = get_firebase_app()
    expected_project = _configured_project_id()

    try:
        decoded = firebase_auth.verify_id_token(clean_token, app=app, check_revoked=False)
    except Exception as exc:
        raise InvalidFirebaseTokenError("Invalid or expired authentication token.") from exc

    if not isinstance(decoded, dict):
        raise InvalidFirebaseTokenError("Invalid authentication token payload.")

    uid = str(decoded.get("uid") or decoded.get("sub") or "").strip()
    if not uid:
        raise InvalidFirebaseTokenError("Authentication token is missing user identity.")

    if expected_project:
        audience = str(decoded.get("aud") or "").strip()
        if audience and audience != expected_project:
            raise InvalidFirebaseTokenError("Authentication token does not match the configured Firebase project.")

    email_verified = decoded.get("email_verified") is True
    if not email_verified:
        raise EmailNotVerifiedError("Please verify your email before accessing BriefFlow.")

    email_raw = decoded.get("email")
    name_raw = decoded.get("name")
    return FirebaseUser(
        uid=uid,
        email=str(email_raw).strip() if isinstance(email_raw, str) and email_raw.strip() else None,
        email_verified=True,
        display_name=str(name_raw).strip() if isinstance(name_raw, str) and name_raw.strip() else None,
    )


def revoke_firebase_refresh_tokens(uid: str) -> None:
    """Revoke refresh tokens for the given Firebase user UID."""
    app = get_firebase_app()
    firebase_auth.revoke_refresh_tokens(uid, app=app)


def derive_workspace_uuid(firebase_uid: str) -> UUID:
    """Derive a stable UUID5 owner key for non-PostgreSQL storage (e.g. local brief JSON)."""
    return uuid5(NAMESPACE_URL, f"briefflow:firebase:{firebase_uid.strip()}")
