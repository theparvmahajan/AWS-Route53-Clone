import ipaddress
import re
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse, PlainTextResponse
from sqlalchemy.orm import Session

from . import bind, models, schemas
from .auth import current_user
from .database import get_db
from .zones import get_zone

router = APIRouter(prefix="/hosted-zones/{zone_id}/records", tags=["records"], dependencies=[Depends(current_user)])
T = models.RecordType

_LABEL = r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
_HOST = re.compile(rf"^(?:{_LABEL}\.)*{_LABEL}\.?$")
_CAA = re.compile(r'^(0|128)\s+(issue|issuewild|iodef)\s+"[^"]+"$')


def _ip(cls):
    def check(v: str) -> bool:
        try:
            cls(v)
            return True
        except ValueError:
            return False
    return check


def _host(v: str) -> bool:
    return len(v) <= 254 and bool(_HOST.match(v))


def _numbers_then_host(count: int):
    """MX: '<priority> <host>'; SRV: '<priority> <weight> <port> <host>'."""
    def check(v: str) -> bool:
        parts = v.split(" ")
        return len(parts) == count + 1 and all(p.isdigit() and int(p) <= 65535 for p in parts[:count]) and _host(parts[-1])
    return check


# record type -> (validator for ONE value line, error message)
RULES = {
    T.A: (_ip(ipaddress.IPv4Address), "Invalid IPv4 address, expected e.g. 192.0.2.1"),
    T.AAAA: (_ip(ipaddress.IPv6Address), "Invalid IPv6 address, expected e.g. 2001:db8::1"),
    T.TXT: (lambda v: len(v) <= 255, "Each TXT value must be 255 characters or fewer"),
    T.CAA: (lambda v: bool(_CAA.match(v)), 'CAA value must look like: 0 issue "letsencrypt.org"'),
    T.MX: (_numbers_then_host(1), "MX value must look like: 10 mail.example.com"),
    T.SRV: (_numbers_then_host(3), "SRV value must look like: 10 5 5060 sip.example.com"),
    **{t: (_host, f"Invalid domain name for {t.value} record") for t in (T.CNAME, T.NS, T.PTR)},
}


def validate(t: T, value: str, alias: bool = False) -> str:
    """Checks every line of `value` for the record type and returns it cleaned up."""
    lines = [line.strip() for line in value.splitlines() if line.strip()]
    if not lines:
        raise HTTPException(422, "Value is required")
    if t == T.CNAME and len(lines) > 1:
        raise HTTPException(422, "A CNAME record can have only one value")
    check, message = (_host, "Alias target must be a DNS name") if alias else RULES.get(t, (lambda v: True, ""))
    if not all(check(line) for line in lines):
        raise HTTPException(422, message)
    return "\n".join(lines)


def full_name(name: str, zone: models.HostedZone) -> str:
    """'' or '@' -> zone apex; 'www' -> 'www.<zone>'; names already inside the zone are kept."""
    n = name.strip().rstrip(".").lower()
    if n in ("", "@") or n == zone.name:
        return zone.name
    return n if n.endswith("." + zone.name) else f"{n}.{zone.name}"


def is_default(rec: models.DNSRecord, zone: models.HostedZone) -> bool:
    return rec.type in (T.NS, T.SOA) and rec.name == zone.name


def get_record(db: Session, zone_id: str, record_id: str) -> models.DNSRecord:
    rec = db.query(models.DNSRecord).filter_by(id=record_id, hosted_zone_id=zone_id).first()
    if not rec:
        raise HTTPException(404, "Record not found")
    return rec


@router.get("", response_model=schemas.Page[schemas.RecordOut])
def list_records(
    zone_id: str,
    search: Optional[str] = None,
    type: Optional[T] = None,
    alias: Optional[bool] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sort: Literal["name", "type", "ttl", "value", "created_at"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
    db: Session = Depends(get_db),
):
    get_zone(db, zone_id)
    q = db.query(models.DNSRecord).filter_by(hosted_zone_id=zone_id)
    if search:
        term = f"%{search}%"
        q = q.filter(models.DNSRecord.name.ilike(term) | models.DNSRecord.value.ilike(term))
    if type:
        q = q.filter_by(type=type)
    if alias is not None:
        q = q.filter_by(alias=alias)
    col = getattr(models.DNSRecord, sort)
    rows = q.order_by(col.asc() if order == "asc" else col.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {"data": rows, "total": q.count(), "page": page, "page_size": page_size}


@router.get("/export")
def export_records(zone_id: str, format: Literal["json", "bind"] = "json", db: Session = Depends(get_db)):
    zone = get_zone(db, zone_id)
    recs = db.query(models.DNSRecord).filter_by(hosted_zone_id=zone_id).order_by(models.DNSRecord.name, models.DNSRecord.type).all()
    if format == "bind":
        return PlainTextResponse(bind.to_bind(zone, recs))
    return JSONResponse(jsonable_encoder({
        "zone": schemas.ZoneOut.model_validate(zone),
        "records": [schemas.RecordOut.model_validate(r) for r in recs],
    }))


@router.post("/import")
def import_records(zone_id: str, body: schemas.ImportBody, db: Session = Depends(get_db)):
    """Imports a BIND zone file. Valid records are added; the rest are reported back in `skipped`."""
    zone = get_zone(db, zone_id)
    rows, skipped = bind.parse(body.content, zone.name)
    imported = 0
    for row in rows:
        try:
            row["value"] = validate(row["type"], row["value"])
        except HTTPException as e:
            skipped.append(f"{row['name']} {row['type'].value}: {e.detail}")
            continue
        db.add(models.DNSRecord(hosted_zone_id=zone_id, **row))
        imported += 1
    db.commit()
    return {"imported": imported, "skipped": skipped}


@router.post("/bulk-delete", status_code=204)
def bulk_delete(zone_id: str, body: schemas.BulkDelete, db: Session = Depends(get_db)):
    zone = get_zone(db, zone_id)
    recs = db.query(models.DNSRecord).filter(models.DNSRecord.hosted_zone_id == zone_id, models.DNSRecord.id.in_(body.ids)).all()
    if any(is_default(r, zone) for r in recs):
        raise HTTPException(400, "The default NS and SOA records can't be deleted")
    for r in recs:
        db.delete(r)
    db.commit()


@router.get("/{record_id}", response_model=schemas.RecordOut)
def read_record(zone_id: str, record_id: str, db: Session = Depends(get_db)):
    return get_record(db, zone_id, record_id)


@router.post("", response_model=schemas.RecordOut, status_code=201)
def create_record(zone_id: str, body: schemas.RecordCreate, db: Session = Depends(get_db)):
    zone = get_zone(db, zone_id)
    if body.type == T.SOA:
        raise HTTPException(422, "SOA records are created automatically with the hosted zone")
    data = {**body.model_dump(), "name": full_name(body.name, zone), "value": validate(body.type, body.value, body.alias)}
    rec = models.DNSRecord(hosted_zone_id=zone_id, **data)
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rec


@router.put("/{record_id}", response_model=schemas.RecordOut)
def update_record(zone_id: str, record_id: str, body: schemas.RecordUpdate, db: Session = Depends(get_db)):
    zone = get_zone(db, zone_id)
    rec = get_record(db, zone_id, record_id)
    changes = body.model_dump(exclude_unset=True)
    if "name" in changes:
        changes["name"] = full_name(changes["name"], zone)
    merged = {k: changes.get(k, getattr(rec, k)) for k in ("type", "value", "alias")}
    if merged["type"] != T.SOA:
        changes["value"] = validate(merged["type"], merged["value"], merged["alias"])
    for key, value in changes.items():
        setattr(rec, key, value)
    db.commit()
    db.refresh(rec)
    return rec


@router.delete("/{record_id}", status_code=204)
def delete_record(zone_id: str, record_id: str, db: Session = Depends(get_db)):
    rec = get_record(db, zone_id, record_id)
    if is_default(rec, get_zone(db, zone_id)):
        raise HTTPException(400, "The default NS and SOA records can't be deleted")
    db.delete(rec)
    db.commit()
