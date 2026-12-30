
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from app.database import get_db
from app.services.web_detector import detect_web_threats


router = APIRouter(
    prefix="/api/web-security",
    tags=["OWASP Security Engine"]
)


class WebRequestInput(BaseModel):
    source_ip: str
    destination_ip: str
    url: Optional[str] = ""
    query: Optional[str] = ""
    body: Optional[str] = ""
    headers: Optional[dict] = {}


@router.post("/inspect")
def inspect_web_request(
    request: WebRequestInput,
    db: Session = Depends(get_db)
):
    """
    Inspect an HTTP request for common web attack patterns.
    """

    request_data = request.model_dump()

    return detect_web_threats(
        db=db,
        request_data=request_data
    )
