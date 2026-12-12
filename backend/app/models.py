import enum
import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Enum, ForeignKey, Integer, String, Text, func, select
from sqlalchemy.orm import column_property, relationship

from .database import Base


class ZoneType(str, enum.Enum):
    PUBLIC = "Public"
    PRIVATE = "Private"


class RecordType(str, enum.Enum):
    A = "A"
    AAAA = "AAAA"
    CNAME = "CNAME"
    TXT = "TXT"
    MX = "MX"
    NS = "NS"
    PTR = "PTR"
    SRV = "SRV"
    CAA = "CAA"
    SOA = "SOA"  # created automatically with every zone


def _id() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    username = Column(String, unique=True, nullable=False)
    password_hash = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class HostedZone(Base):
    __tablename__ = "hosted_zones"
    id = Column(String, primary_key=True, default=_id)
    name = Column(String, nullable=False, index=True)
    type = Column(Enum(ZoneType), nullable=False, default=ZoneType.PUBLIC)
    comment = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    records = relationship("DNSRecord", cascade="all, delete-orphan")


class DNSRecord(Base):
    __tablename__ = "dns_records"
    id = Column(String, primary_key=True, default=_id)
    hosted_zone_id = Column(String, ForeignKey("hosted_zones.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String, nullable=False)
    type = Column(Enum(RecordType), nullable=False)
    value = Column(Text, nullable=False)  # one value per line; MX/SRV values include priority etc.
    ttl = Column(Integer, default=300)
    alias = Column(Boolean, default=False)  # alias record: `value` holds the target DNS name
    evaluate_health = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


# Derived on read, so it can never drift out of sync with the records table.
HostedZone.record_count = column_property(
    select(func.count(DNSRecord.id))
    .where(DNSRecord.hosted_zone_id == HostedZone.id)
    .correlate_except(DNSRecord)
    .scalar_subquery()
)
