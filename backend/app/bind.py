"""BIND zone-file import/export."""
import shlex
from typing import Optional

from .models import RecordType


def _fqdn(name: str) -> str:
    return name if name.endswith(".") else name + "."


def _bind_value(rtype: str, v: str) -> str:
    if rtype in ("CNAME", "NS", "PTR"):
        return _fqdn(v)
    if rtype in ("MX", "SRV"):
        *numbers, host = v.split(" ")
        return " ".join(numbers + [_fqdn(host)])
    if rtype == "TXT":
        return '"' + v.replace('"', '\\"') + '"'
    return v


def to_bind(zone, records) -> str:
    lines = [f"$ORIGIN {_fqdn(zone.name)}"]
    for r in records:
        if r.alias:  # BIND has no alias records
            lines.append(f"; alias record {r.name} -> {r.value} (not exportable)")
            continue
        for v in r.value.splitlines():
            lines.append(f"{_fqdn(r.name)}\t{r.ttl}\tIN\t{r.type.value}\t{_bind_value(r.type.value, v)}")
    return "\n".join(lines) + "\n"


def _strip_comment(line: str) -> str:
    out, quoted = [], False
    for ch in line:
        quoted ^= ch == '"'
        if ch == ";" and not quoted:
            break
        out.append(ch)
    return "".join(out)


def _resolve(name: str, origin: str) -> str:
    if name == "@":
        return origin
    return name[:-1] if name.endswith(".") else f"{name}.{origin}"


def parse(text: str, zone_name: str):
    """Returns (rows, skipped). Unsupported types (SOA, ...) and malformed lines are skipped."""
    origin, default_ttl, last, depth = zone_name.rstrip("."), 300, None, 0
    rows, skipped = [], []
    for raw in text.splitlines():
        line = _strip_comment(raw).rstrip()
        if not line.strip():
            continue
        if depth:  # inside a ( ... ) block such as an SOA
            depth += line.count("(") - line.count(")")
            continue
        try:
            parts = shlex.split(line)
            if parts[0] == "$ORIGIN":
                origin = parts[1].rstrip(".")
                continue
            if parts[0] == "$TTL":
                default_ttl = int(parts[1])
                continue
            if parts[0].startswith("$"):
                continue
            depth = max(0, line.count("(") - line.count(")"))
            name = last if raw[0].isspace() else parts.pop(0)
            if name is None:
                raise ValueError("no owner name")
            last, ttl = name, default_ttl
            while parts and (parts[0].isdigit() or parts[0].upper() == "IN"):
                tok = parts.pop(0)
                if tok.isdigit():
                    ttl = int(tok)
            rtype = parts.pop(0).upper()
            if rtype not in RecordType.__members__ or rtype == "SOA":
                skipped.append(f"{name} {rtype}: unsupported type")
                continue
            row = dict(name=_resolve(name, origin), type=RecordType[rtype], ttl=ttl)
            if rtype == "MX":
                row["value"] = f"{int(parts[0])} {_resolve(parts[1], origin)}"
            elif rtype == "SRV":
                row["value"] = " ".join(parts[:3]) + f" {_resolve(parts[3], origin)}"
            elif rtype == "TXT":
                row["value"] = "".join(parts)
            elif rtype == "CAA":
                row["value"] = f'{parts[0]} {parts[1]} "{parts[2]}"'
            elif rtype in ("CNAME", "NS", "PTR"):
                row["value"] = _resolve(parts[0], origin)
            else:
                row["value"] = parts[0]
            rows.append(row)
        except (IndexError, ValueError):
            skipped.append(f"Could not parse: {line.strip()}")
    return rows, skipped
