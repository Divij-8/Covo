"""Optional informational mail for a fresh password session. Never gate sign-in."""

import logging
import smtplib
import ssl
from datetime import UTC, datetime
from email.message import EmailMessage
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import BackgroundTasks
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.auth.identity import AuthIdentity
from app.modules.users.models import LoginNotice

logger = logging.getLogger("covo.auth")


def send_notice(settings: Settings, address: str, when: datetime) -> None:
    try:
        message = EmailMessage()
        message["From"] = settings.smtp_from
        message["To"] = address
        message["Subject"] = "New sign-in to Covo"
        time = when.astimezone(ZoneInfo("Asia/Kolkata")).strftime("%d %b %Y at %I:%M %p IST")
        message.set_content(
            f"Your Covo account was signed in on {time}.\n\nIf this was you, no action is needed. If you don't recognize this sign-in, open Covo and reset your password."
        )
        context = ssl.create_default_context()
        if settings.smtp_port == 465:
            connection = smtplib.SMTP_SSL(
                settings.smtp_host, settings.smtp_port, timeout=8, context=context
            )
        else:
            connection = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=8)
        with connection as smtp:
            if settings.smtp_port != 465:
                smtp.starttls(context=context)
            if settings.smtp_user:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(message)
    except Exception:
        logger.warning("Login notification delivery failed")


def queue_notice(
    identity: AuthIdentity, settings: Settings, db: Session, tasks: BackgroundTasks
) -> None:
    if not (
        settings.smtp_host
        and settings.smtp_from
        and identity.method == "supabase_jwt"
        and identity.email
        and identity.session_id
        and identity.password_time
    ):
        return
    now = datetime.now(UTC)
    if not 0 <= now.timestamp() - identity.password_time <= 300:
        return
    try:
        session_id = UUID(identity.session_id)
    except ValueError:
        return
    try:
        if db.get(LoginNotice, session_id) is not None:
            return
        db.add(LoginNotice(session_id=session_id))
        db.commit()
    except IntegrityError:
        db.rollback()
        return
    except SQLAlchemyError:
        db.rollback()
        logger.warning("Login notification could not be recorded")
        return
    tasks.add_task(
        send_notice, settings, identity.email, datetime.fromtimestamp(identity.password_time, UTC)
    )
