from datetime import datetime
from typing import Generic, List, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, Field

from .models import RecordType, ZoneType

T = TypeVar("T")


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Login(BaseModel):
    username: str
    password: str


class UserOut(ORM):
    id: int
    username: str
    created_at: datetime


class ZoneCreate(BaseModel):
    name: str = Field(min_length=1, max_length=253, pattern=r"^[A-Za-z0-9*_.-]+\.?$")
    type: ZoneType = ZoneType.PUBLIC
    comment: Optional[str] = None


class ZoneUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[ZoneType] = None
    comment: Optional[str] = None


class ZoneOut(ORM):
    id: str
    name: str
    type: ZoneType
    comment: Optional[str]
    record_count: int
    created_at: datetime
    updated_at: datetime


class RecordCreate(BaseModel):
    name: str = ""  # empty or "@" = zone apex
    type: RecordType
    value: str = Field(min_length=1)
    ttl: int = Field(default=300, ge=0, le=2147483647)
    alias: bool = False
    evaluate_health: bool = False


class RecordUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[RecordType] = None
    value: Optional[str] = None
    ttl: Optional[int] = Field(default=None, ge=0, le=2147483647)
    alias: Optional[bool] = None
    evaluate_health: Optional[bool] = None


class RecordOut(ORM):
    id: str
    hosted_zone_id: str
    name: str
    type: RecordType
    value: str
    ttl: int
    alias: bool
    evaluate_health: bool
    created_at: datetime
    updated_at: datetime


class Page(BaseModel, Generic[T]):
    data: List[T]
    total: int
    page: int
    page_size: int


class BulkDelete(BaseModel):
    ids: List[str]


class ImportBody(BaseModel):
    content: str
