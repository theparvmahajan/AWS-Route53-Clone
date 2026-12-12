import random
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from . import models, schemas
from .auth import current_user
from .database import get_db

router = APIRouter(prefix="/hosted-zones", tags=["hosted-zones"], dependencies=[Depends(current_user)])


def get_zone(db: Session, zone_id: str) -> models.HostedZone:
    zone = db.get(models.HostedZone, zone_id)
    if not zone:
        raise HTTPException(404, "Hosted zone not found")
    return zone


def new_zone(db: Session, name: str, **data) -> models.HostedZone:
    """Creates a zone with the default NS and SOA records every Route 53 zone starts with."""
    name = name.strip().lower().rstrip(".")
    ns = [f"ns-{random.randint(100, 2047)}.awsdns-{random.randint(0, 63):02d}.{tld}." for tld in ("net", "org", "com", "co.uk")]
    soa = f"{ns[0]} awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400"
    R, T = models.DNSRecord, models.RecordType
    zone = models.HostedZone(name=name, **data)
    zone.records = [R(name=name, type=T.NS, value="\n".join(ns), ttl=172800), R(name=name, type=T.SOA, value=soa, ttl=900)]
    db.add(zone)
    db.commit()
    db.refresh(zone)
    return zone


@router.get("", response_model=schemas.Page[schemas.ZoneOut])
def list_zones(
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sort: Literal["name", "type", "record_count", "comment", "id", "created_at"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
    db: Session = Depends(get_db),
):
    q = db.query(models.HostedZone)
    if search:
        term = f"%{search}%"
        q = q.filter(or_(models.HostedZone.name.ilike(term), models.HostedZone.comment.ilike(term), models.HostedZone.id.ilike(term)))
    col = getattr(models.HostedZone, sort)
    rows = q.order_by(col.asc() if order == "asc" else col.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {"data": rows, "total": q.count(), "page": page, "page_size": page_size}


@router.get("/{zone_id}", response_model=schemas.ZoneOut)
def read_zone(zone_id: str, db: Session = Depends(get_db)):
    return get_zone(db, zone_id)


@router.post("", response_model=schemas.ZoneOut, status_code=201)
def create_zone(body: schemas.ZoneCreate, db: Session = Depends(get_db)):
    return new_zone(db, **body.model_dump())


@router.put("/{zone_id}", response_model=schemas.ZoneOut)
def update_zone(zone_id: str, body: schemas.ZoneUpdate, db: Session = Depends(get_db)):
    zone = get_zone(db, zone_id)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(zone, key, value)
    db.commit()
    db.refresh(zone)
    return zone


@router.delete("/{zone_id}", status_code=204)
def delete_zone(zone_id: str, db: Session = Depends(get_db)):
    db.delete(get_zone(db, zone_id))  # ORM cascade removes the zone's records
    db.commit()
