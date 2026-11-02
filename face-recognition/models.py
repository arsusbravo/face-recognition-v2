from pydantic import BaseModel
from typing import Optional


class FaceRecord(BaseModel):
    id: str
    name: str
    created_at: str


class RegisterResponse(BaseModel):
    id: str
    name: str
    message: str


class IdentifyResponse(BaseModel):
    matched: bool
    name: Optional[str] = None
    id: Optional[str] = None
    similarity: Optional[float] = None


class CompareResponse(BaseModel):
    similarity: float
    is_same_person: bool


class SearchResult(BaseModel):
    id: str
    name: str
    similarity: float


class FaceMatch(BaseModel):
    id: str
    name: str
    similarity: float


class FaceDetection(BaseModel):
    face_index: int
    bbox: list[float]
    matches: list[FaceMatch]
