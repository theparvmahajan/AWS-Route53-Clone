import os
from datetime import datetime, timedelta

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from . import models, schemas
from .database import get_db

SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-me")
TOKEN_MINUTES = 60

router = APIRouter(prefix="/auth", tags=["auth"])


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def current_user(request: Request, db: Session = Depends(get_db)) -> models.User:
    """Reads the JWT from the httpOnly cookie; used as a dependency on protected routers."""
    try:
        payload = jwt.decode(request.cookies.get("access_token", ""), SECRET_KEY, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Not authenticated")
    user = db.query(models.User).filter_by(username=payload.get("sub")).first()
    if not user:
        raise HTTPException(401, "User not found")
    return user


@router.post("/login")
def login(body: schemas.Login, response: Response, db: Session = Depends(get_db)):
    user = db.query(models.User).filter_by(username=body.username).first()
    if not user or not bcrypt.checkpw(body.password.encode(), user.password_hash.encode()):
        raise HTTPException(401, "Incorrect username or password")
    exp = datetime.utcnow() + timedelta(minutes=TOKEN_MINUTES)
    token = jwt.encode({"sub": user.username, "exp": exp}, SECRET_KEY, algorithm="HS256")
    response.set_cookie(
        "access_token", token, httponly=True, samesite="lax",
        secure=os.getenv("COOKIE_SECURE") == "1", max_age=TOKEN_MINUTES * 60,
    )
    return {"message": "Login successful", "username": user.username}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("access_token")
    return {"message": "Logged out"}


@router.get("/me", response_model=schemas.UserOut)
def me(user: models.User = Depends(current_user)):
    return user
