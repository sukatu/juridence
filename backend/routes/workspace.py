from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, validator
from sqlalchemy import MetaData, Table, func, select
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models.payment import Payment, PaymentStatus
from models.request_details import EntityType, Priority, RequestDetails, RequestStatus, RequestType
from models.security import LoginSession, SecurityEvent, TwoFactorAuth
from models.tenant import Tenant
from models.user import User, UserRole, UserStatus


router = APIRouter(prefix="/api/workspace", tags=["workspace"])


class WorkspaceRequestCreate(BaseModel):
    request_type: RequestType = RequestType.OTHER
    entity_type: EntityType = EntityType.COMPANY
    entity_id: Optional[int] = None
    entity_name: Optional[str] = None
    case_suit_number: Optional[str] = None
    message: str
    priority: Priority = Priority.MEDIUM
    is_urgent: bool = False

    @validator("message")
    def validate_message(cls, value):
        value = (value or "").strip()
        if len(value) < 10:
            raise ValueError("Please provide at least 10 characters describing the request")
        return value

    @validator("entity_name", "case_suit_number")
    def clean_optional_text(cls, value):
        return value.strip() if value and value.strip() else None


class WorkspaceBrandingUpdate(BaseModel):
    app_name: Optional[str] = None
    app_tagline: Optional[str] = None
    logo_url: Optional[str] = None
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    accent_color: Optional[str] = None
    font_family: Optional[str] = None

    @validator("primary_color", "secondary_color", "accent_color")
    def validate_colour(cls, value):
        if value is None:
            return value
        value = value.strip()
        if len(value) != 7 or not value.startswith("#"):
            raise ValueError("Colours must use six-digit hexadecimal notation")
        try:
            int(value[1:], 16)
        except ValueError as exc:
            raise ValueError("Colours must use six-digit hexadecimal notation") from exc
        return value.upper()

    @validator("app_name", "app_tagline", "font_family")
    def clean_branding_text(cls, value):
        return value.strip() if value and value.strip() else None

    @validator("logo_url")
    def validate_logo_url(cls, value):
        value = value.strip() if value and value.strip() else None
        if value and not value.startswith(("https://", "http://", "/")):
            raise ValueError("Logo URLs must use HTTP, HTTPS or an application-relative path")
        return value


def _workspace_users(db: Session, current_user: User):
    organization = (current_user.organization or "").strip()
    if current_user.tenant_id:
        return db.query(User).filter(User.tenant_id == current_user.tenant_id)
    if organization:
        return db.query(User).filter(
            func.lower(func.trim(User.organization)) == organization.lower()
        )
    return db.query(User).filter(User.id == current_user.id)


def _is_workspace_admin(user: User) -> bool:
    role = user.role.value if hasattr(user.role, "value") else str(user.role or "user")
    return bool(user.is_admin or user.is_tenant_admin or role == UserRole.ADMIN.value)


def _role_label(user: User) -> str:
    role = user.role.value if hasattr(user.role, "value") else str(user.role or "user")
    if _is_workspace_admin(user):
        return "Workspace administrator"
    if user.user_type == "court_registrar":
        return "Court registrar"
    if role == UserRole.PREMIUM.value:
        return "Premium member"
    return "Workspace member"


def _status_value(user: User) -> str:
    return user.status.value if hasattr(user.status, "value") else str(user.status or "active")


def _workspace_organization_names(db: Session, current_user: User):
    names = {(current_user.organization or "").strip().lower()}
    if current_user.tenant_id:
        tenant_name = db.query(Tenant.name).filter(Tenant.id == current_user.tenant_id).scalar()
        names.add((tenant_name or "").strip().lower())
    return sorted(name for name in names if name)


def _workspace_request_query(db: Session, current_user: User):
    query = db.query(RequestDetails)
    organizations = _workspace_organization_names(db, current_user)
    if _is_workspace_admin(current_user) and organizations:
        return query.filter(
            func.lower(func.trim(RequestDetails.requester_organization)).in_(organizations)
        )
    return query.filter(func.lower(RequestDetails.requester_email) == current_user.email.lower())


def _workspace_primary_organization(db: Session, current_user: User):
    organizations = _workspace_organization_names(db, current_user)
    if current_user.tenant_id:
        tenant_name = db.query(Tenant.name).filter(Tenant.id == current_user.tenant_id).scalar()
        if tenant_name and tenant_name.strip():
            return tenant_name.strip()
    return current_user.organization or (organizations[0] if organizations else None)


def _request_value(value):
    return value.value if hasattr(value, "value") else value


def _workspace_request_payload(item: RequestDetails):
    return {
        "id": item.id,
        "reference": f"REQ-{item.id:05d}",
        "request_type": _request_value(item.request_type),
        "entity_type": _request_value(item.entity_type),
        "entity_id": item.entity_id,
        "entity_name": item.entity_name,
        "case_suit_number": item.case_suit_number,
        "message": item.message,
        "status": _request_value(item.status),
        "priority": _request_value(item.priority),
        "is_urgent": bool(item.is_urgent),
        "requester_name": item.requester_name,
        "requester_email": item.requester_email,
        "requester_organization": item.requester_organization,
        "assigned_to": item.assigned_to,
        "response_message": item.response_message,
        "created_at": item.created_at.isoformat() if item.created_at else None,
        "updated_at": item.updated_at.isoformat() if item.updated_at else None,
        "completed_at": item.completed_at.isoformat() if item.completed_at else None,
    }


def _tenant_branding_payload(tenant: Optional[Tenant], current_user: User):
    return {
        "tenant_id": tenant.id if tenant else current_user.tenant_id,
        "organization": tenant.name if tenant else (current_user.organization or "Personal workspace"),
        "app_name": tenant.app_name if tenant else "Juridence",
        "app_tagline": tenant.app_tagline if tenant else "Due diligence platform",
        "logo_url": tenant.logo_url if tenant else None,
        "primary_color": tenant.primary_color if tenant else "#022658",
        "secondary_color": tenant.secondary_color if tenant else "#0A3270",
        "accent_color": tenant.accent_color if tenant else "#1D5FB8",
        "font_family": tenant.font_family if tenant else "Inter",
        "can_manage": bool(tenant and _is_workspace_admin(current_user)),
    }


def _workspace_log_rows(
    db: Session,
    table_name: str,
    member_ids: list[int],
    start_date: datetime,
):
    """Read legacy or current log schemas without altering either table."""
    table = Table(table_name, MetaData(), autoload_with=db.get_bind())
    created_column = table.c.get("created_at")
    if created_column is None:
        created_column = table.c.get("timestamp")
    if created_column is None or table.c.get("user_id") is None:
        return []
    statement = (
        select(table)
        .where(table.c.user_id.in_(member_ids), created_column >= start_date)
        .order_by(created_column.desc())
        .limit(2000)
    )
    return [dict(row) for row in db.execute(statement).mappings().all()]


@router.get("/security-summary")
async def get_workspace_security_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    two_fa = db.query(TwoFactorAuth).filter(TwoFactorAuth.user_id == current_user.id).first()
    sessions = db.query(LoginSession).filter(
        LoginSession.user_id == current_user.id,
        LoginSession.is_active == True,
    ).order_by(LoginSession.last_activity.desc()).limit(10).all()
    recent_event = db.query(SecurityEvent).filter(
        SecurityEvent.user_id == current_user.id,
    ).order_by(SecurityEvent.created_at.desc()).first()

    score = 0
    if current_user.hashed_password:
        score += 25
    if current_user.is_verified:
        score += 25
    if two_fa and two_fa.is_enabled:
        score += 30
    if current_user.last_login:
        score += 20

    return {
        "two_factor": {
            "configured": bool(two_fa and two_fa.method),
            "enabled": bool(two_fa and two_fa.is_enabled),
            "method": two_fa.method if two_fa else None,
            "last_used": two_fa.last_used.isoformat() if two_fa and two_fa.last_used else None,
        },
        "active_sessions": [
            {
                "id": session.id,
                "ip_address": session.ip_address,
                "user_agent": session.user_agent,
                "last_activity": session.last_activity.isoformat(),
                "expires_at": session.expires_at.isoformat(),
            }
            for session in sessions
        ],
        "recent_event": {
            "description": recent_event.description,
            "created_at": recent_event.created_at.isoformat(),
        } if recent_event else None,
        "has_password": bool(current_user.hashed_password),
        "is_verified": bool(current_user.is_verified),
        "security_score": score,
    }


@router.get("/team")
async def get_workspace_team(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    users = _workspace_users(db, current_user).order_by(User.first_name, User.last_name).all()
    members = [
        {
            "id": user.id,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "email": user.email,
            "organization": user.organization,
            "job_title": user.job_title,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
            "role_label": _role_label(user),
            "status": _status_value(user),
            "is_admin": _is_workspace_admin(user),
            "user_type": user.user_type,
            "is_verified": user.is_verified,
            "last_login": user.last_login.isoformat() if user.last_login else None,
            "created_at": user.created_at.isoformat() if user.created_at else None,
            "is_current_user": user.id == current_user.id,
        }
        for user in users
    ]
    status_counts = {
        status.value: sum(1 for user in users if _status_value(user) == status.value)
        for status in UserStatus
    }
    role_counts = {}
    for user in users:
        label = _role_label(user)
        role_counts[label] = role_counts.get(label, 0) + 1

    return {
        "organization": current_user.organization or "Personal workspace",
        "tenant_id": current_user.tenant_id,
        "can_manage": _is_workspace_admin(current_user),
        "members": members,
        "stats": {
            "total": len(users),
            "active": status_counts.get(UserStatus.ACTIVE.value, 0),
            "pending": status_counts.get(UserStatus.PENDING.value, 0),
            "inactive": status_counts.get(UserStatus.INACTIVE.value, 0),
            "administrators": sum(1 for user in users if _is_workspace_admin(user)),
            "role_counts": role_counts,
        },
    }


@router.get("/requests")
async def get_workspace_requests(
    status: Optional[RequestStatus] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    base_query = _workspace_request_query(db, current_user)
    count_rows = (
        base_query.with_entities(RequestDetails.status, func.count(RequestDetails.id))
        .group_by(RequestDetails.status)
        .all()
    )
    counts = {value.value: 0 for value in RequestStatus}
    for request_status, count in count_rows:
        counts[_request_value(request_status)] = count

    query = base_query
    if status:
        query = query.filter(RequestDetails.status == status)
    items = query.order_by(RequestDetails.created_at.desc()).limit(limit).all()
    return {
        "can_manage": _is_workspace_admin(current_user),
        "requests": [_workspace_request_payload(item) for item in items],
        "stats": {
            "total": sum(counts.values()),
            "shown": len(items),
            "open": counts.get(RequestStatus.PENDING.value, 0) + counts.get(RequestStatus.IN_PROGRESS.value, 0),
            "completed": counts.get(RequestStatus.COMPLETED.value, 0),
            "rejected": counts.get(RequestStatus.REJECTED.value, 0),
            "cancelled": counts.get(RequestStatus.CANCELLED.value, 0),
            "by_status": counts,
        },
    }


@router.post("/requests")
async def create_workspace_request(
    request_data: WorkspaceRequestCreate,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    display_name = f"{current_user.first_name} {current_user.last_name}".strip() or current_user.email
    item = RequestDetails(
        request_type=request_data.request_type,
        entity_type=request_data.entity_type,
        entity_id=request_data.entity_id,
        entity_name=request_data.entity_name,
        case_suit_number=request_data.case_suit_number,
        message=request_data.message,
        status=RequestStatus.PENDING,
        requester_name=display_name,
        requester_email=current_user.email,
        requester_phone=current_user.phone_number,
        requester_organization=_workspace_primary_organization(db, current_user),
        priority=request_data.priority,
        is_urgent=request_data.is_urgent,
        source_ip=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
        referrer=request.headers.get("referer"),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _workspace_request_payload(item)


@router.get("/requests/{request_id}")
async def get_workspace_request(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = _workspace_request_query(db, current_user).filter(RequestDetails.id == request_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Request not found in this workspace")
    return _workspace_request_payload(item)


@router.get("/payments")
async def get_workspace_payments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member_ids = [current_user.id]
    if _is_workspace_admin(current_user):
        member_ids = [user.id for user in _workspace_users(db, current_user).all()] or member_ids
    payments = db.query(Payment).filter(Payment.user_id.in_(member_ids)).order_by(Payment.created_at.desc()).limit(250).all()
    rows = []
    for payment in payments:
        status_value = _request_value(payment.status)
        rows.append({
            "id": payment.id,
            "reference": f"PAY-{payment.id:06d}",
            "subscription_id": payment.subscription_id,
            "user_id": payment.user_id,
            "amount": float(payment.amount or 0),
            "currency": payment.currency,
            "status": status_value,
            "payment_method": payment.payment_method,
            "last_four": payment.last_four,
            "billing_period_start": payment.billing_period_start.isoformat() if payment.billing_period_start else None,
            "billing_period_end": payment.billing_period_end.isoformat() if payment.billing_period_end else None,
            "created_at": payment.created_at.isoformat() if payment.created_at else None,
            "paid_at": payment.paid_at.isoformat() if payment.paid_at else None,
        })
    completed = [row for row in rows if row["status"] == PaymentStatus.COMPLETED.value]
    pending = [row for row in rows if row["status"] == PaymentStatus.PENDING.value]
    return {
        "payments": rows,
        "stats": {
            "total": len(rows),
            "paid": len(completed),
            "pending": len(pending),
            "paid_value": round(sum(row["amount"] for row in completed), 2),
            "pending_value": round(sum(row["amount"] for row in pending), 2),
        },
    }


@router.get("/branding")
async def get_workspace_branding(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tenant = db.query(Tenant).filter(Tenant.id == current_user.tenant_id).first() if current_user.tenant_id else None
    return _tenant_branding_payload(tenant, current_user)


@router.patch("/branding")
async def update_workspace_branding(
    branding: WorkspaceBrandingUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.tenant_id:
        raise HTTPException(status_code=400, detail="This account is not linked to an organisation workspace")
    if not _is_workspace_admin(current_user):
        raise HTTPException(status_code=403, detail="Only a workspace administrator can update branding")
    tenant = db.query(Tenant).filter(Tenant.id == current_user.tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Organisation workspace not found")
    update_data = branding.dict(exclude_unset=True)
    required_fields = {
        "app_name",
        "app_tagline",
        "primary_color",
        "secondary_color",
        "accent_color",
        "font_family",
    }
    cleared_required_fields = sorted(
        field for field in required_fields if field in update_data and update_data[field] is None
    )
    if cleared_required_fields:
        raise HTTPException(
            status_code=422,
            detail=f"These branding fields cannot be empty: {', '.join(cleared_required_fields)}",
        )
    for field, value in update_data.items():
        setattr(tenant, field, value)
    tenant.updated_by = current_user.id
    db.commit()
    db.refresh(tenant)
    return _tenant_branding_payload(tenant, current_user)


@router.get("/audit")
async def get_workspace_audit(
    days: int = Query(30, ge=1, le=365),
    event_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    members = _workspace_users(db, current_user).all()
    member_ids = [member.id for member in members] or [current_user.id]
    member_map = {
        member.id: {
            "name": f"{member.first_name} {member.last_name}".strip() or member.email,
            "email": member.email,
        }
        for member in members
    }
    start_date = datetime.utcnow() - timedelta(days=days)

    audit_logs = _workspace_log_rows(db, "audit_logs", member_ids, start_date)
    activity_logs = _workspace_log_rows(db, "activity_logs", member_ids, start_date)
    security_events = _workspace_log_rows(db, "security_events", member_ids, start_date)

    events = []
    for log in audit_logs:
        actor = member_map.get(log.get("user_id"), {})
        created_at = log.get("created_at") or log.get("timestamp")
        old_value = log.get("old_value") if "old_value" in log else log.get("old_values")
        new_value = log.get("new_value") if "new_value" in log else log.get("new_values")
        events.append({
            "id": f"audit-{log.get('id')}",
            "source": "audit",
            "category": "Data change",
            "action": log.get("action") or "CHANGE",
            "resource": log.get("table_name") or "record",
            "record_id": str(log.get("record_id")) if log.get("record_id") is not None else None,
            "field_name": log.get("field_name"),
            "description": f"{str(log.get('action') or 'Change').title()} on {log.get('table_name') or 'record'} record {log.get('record_id')}",
            "old_value": old_value,
            "new_value": new_value,
            "ip_address": str(log.get("ip_address")) if log.get("ip_address") else None,
            "user_agent": log.get("user_agent"),
            "user_id": log.get("user_id"),
            "user_name": actor.get("name", "Unknown user"),
            "user_email": actor.get("email"),
            "created_at": created_at.isoformat(),
        })
    for log in activity_logs:
        actor = member_map.get(log.get("user_id"), {})
        activity_type = str(log.get("activity_type") or "activity")
        severity = str(log.get("severity") or "info")
        events.append({
            "id": f"activity-{log.get('id')}",
            "source": "activity",
            "category": "Workspace activity",
            "action": log.get("action") or activity_type.upper(),
            "resource": log.get("resource_type") or "workspace",
            "record_id": log.get("resource_id"),
            "field_name": None,
            "description": log.get("description") or log.get("action"),
            "old_value": log.get("old_values"),
            "new_value": log.get("new_values"),
            "ip_address": str(log.get("ip_address")) if log.get("ip_address") else None,
            "user_agent": log.get("user_agent"),
            "severity": severity,
            "user_id": log.get("user_id"),
            "user_name": actor.get("name", "Unknown user"),
            "user_email": actor.get("email"),
            "created_at": log.get("created_at").isoformat(),
        })
    for event in security_events:
        actor = member_map.get(event.get("user_id"), {})
        action = str(event.get("event_type") or "security")
        events.append({
            "id": f"security-{event.get('id')}",
            "source": "security",
            "category": "Security",
            "action": action.upper(),
            "resource": "account security",
            "record_id": str(event.get("user_id")),
            "field_name": None,
            "description": event.get("description"),
            "old_value": None,
            "new_value": None,
            "ip_address": str(event.get("ip_address")) if event.get("ip_address") else None,
            "user_agent": event.get("user_agent"),
            "risk_score": event.get("risk_score"),
            "user_id": event.get("user_id"),
            "user_name": actor.get("name", "Unknown user"),
            "user_email": actor.get("email"),
            "created_at": event.get("created_at").isoformat(),
        })

    normalized_type = (event_type or "").strip().lower()
    if normalized_type:
        events = [event for event in events if event["source"] == normalized_type]
    normalized_search = (search or "").strip().lower()
    if normalized_search:
        events = [
            event for event in events
            if normalized_search in " ".join(
                str(event.get(field) or "")
                for field in ("user_name", "user_email", "action", "resource", "record_id", "description")
            ).lower()
        ]

    events.sort(key=lambda event: event["created_at"], reverse=True)
    totals = {
        "total": len(events),
        "data_changes": sum(1 for event in events if event["source"] == "audit"),
        "activity": sum(1 for event in events if event["source"] == "activity"),
        "security_events": sum(1 for event in events if event["source"] == "security"),
        "high_risk": sum(1 for event in events if (event.get("risk_score") or 0) >= 50),
    }
    offset = (page - 1) * limit
    return {
        "organization": current_user.organization or "Personal workspace",
        "events": events[offset:offset + limit],
        "stats": totals,
        "page": page,
        "limit": limit,
        "total": len(events),
        "total_pages": max(1, (len(events) + limit - 1) // limit),
    }
