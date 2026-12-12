"""Seeds the admin user and sample data on first start (when the users table is empty)."""
from sqlalchemy.orm import Session

from . import models
from .auth import hash_password
from .zones import new_zone

Z, T = models.ZoneType, models.RecordType

# (name, type, value, ttl, alias)
SAMPLE = {
    ("example.com", Z.PUBLIC, "Primary public zone"): [
        ("example.com", T.A, "93.184.216.34", 300, False),
        ("www.example.com", T.CNAME, "example.com", 3600, False),
        ("example.com", T.MX, "10 mail.example.com", 3600, False),
        ("example.com", T.TXT, "v=spf1 include:_spf.example.com ~all", 3600, False),
        ("app.example.com", T.A, "codefun-alb-572231311.us-east-1.elb.amazonaws.com", 300, True),
    ],
    ("internal.corp", Z.PRIVATE, "Internal corporate DNS"): [
        ("app.internal.corp", T.A, "10.0.1.50", 60, False),
        ("db.internal.corp", T.A, "10.0.1.100", 60, False),
        ("_sip._tcp.internal.corp", T.SRV, "10 20 5060 sipserver.internal.corp", 300, False),
    ],
    ("api.example.io", Z.PUBLIC, "API subdomain zone"): [
        ("api.example.io", T.A, "203.0.113.42", 300, False),
        ("api.example.io", T.AAAA, "2001:db8::1", 300, False),
        ("api.example.io", T.CAA, '0 issue "letsencrypt.org"', 3600, False),
    ],
}


def seed(db: Session) -> None:
    if db.query(models.User).count():
        return
    db.add(models.User(username="admin", password_hash=hash_password("admin123")))
    for (name, ztype, comment), records in SAMPLE.items():
        zone = new_zone(db, name=name, type=ztype, comment=comment)
        db.add_all(models.DNSRecord(hosted_zone_id=zone.id, name=n, type=t, value=v, ttl=ttl, alias=alias) for n, t, v, ttl, alias in records)
    db.commit()
