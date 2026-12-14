import hmac
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile

import storage
from face_service import face_service
from models import (
    CompareResponse,
    FaceDetection,
    FaceMatch,
    FaceRecord,
    IdentifyResponse,
    RegisterResponse,
    SearchResult,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # face_service is initialized at module import time
    yield


# Shared secret between the Node app and this internal service. When set, every
# /faces route requires it in the X-Internal-Token header. Empty = no check (local dev).
FACE_API_TOKEN = os.environ.get("FACE_API_TOKEN", "")


def require_token(request: Request, x_internal_token: str = Header(default="")):
    if request.url.path == "/health":
        return
    if FACE_API_TOKEN and not hmac.compare_digest(x_internal_token.encode(), FACE_API_TOKEN.encode()):
        raise HTTPException(status_code=401, detail="Unauthorized.")


app = FastAPI(
    title="Face Recognition API",
    lifespan=lifespan,
    dependencies=[Depends(require_token)],
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/faces/register", response_model=RegisterResponse)
async def register_face(
    file: UploadFile = File(...),
    name: str = Form(...),
):
    image_bytes = await file.read()
    embedding = face_service.get_embedding(image_bytes)
    if embedding is None:
        raise HTTPException(status_code=422, detail="No face detected in the image.")

    record = storage.add_face(name, embedding)
    return RegisterResponse(id=record["id"], name=record["name"], message="Face registered successfully.")


@app.post("/faces/identify", response_model=IdentifyResponse)
async def identify_face(file: UploadFile = File(...)):
    image_bytes = await file.read()
    embedding = face_service.get_embedding(image_bytes)
    if embedding is None:
        raise HTTPException(status_code=422, detail="No face detected in the image.")

    record, similarity = storage.find_best_match(embedding)
    if record is None:
        return IdentifyResponse(matched=False, similarity=round(similarity, 4) if similarity >= 0 else None)

    return IdentifyResponse(
        matched=True,
        name=record["name"],
        id=record["id"],
        similarity=round(similarity, 4),
    )


@app.post("/faces/compare", response_model=CompareResponse)
async def compare_faces(
    file1: UploadFile = File(...),
    file2: UploadFile = File(...),
):
    bytes1 = await file1.read()
    bytes2 = await file2.read()

    emb1 = face_service.get_embedding(bytes1)
    if emb1 is None:
        raise HTTPException(status_code=422, detail="No face detected in file1.")

    emb2 = face_service.get_embedding(bytes2)
    if emb2 is None:
        raise HTTPException(status_code=422, detail="No face detected in file2.")

    similarity = face_service.cosine_similarity(emb1, emb2)
    return CompareResponse(
        similarity=round(similarity, 4),
        is_same_person=similarity >= storage.SIMILARITY_THRESHOLD,
    )


@app.post("/faces/search", response_model=list[SearchResult])
async def search_faces(file: UploadFile = File(...), top_k: int = 5):
    image_bytes = await file.read()
    embedding = face_service.get_embedding(image_bytes)
    if embedding is None:
        raise HTTPException(status_code=422, detail="No face detected in the image.")

    results = storage.search_faces(embedding, top_k=top_k)
    return [
        SearchResult(id=record["id"], name=record["name"], similarity=round(similarity, 4))
        for record, similarity in results
    ]


@app.post("/faces/identify-all", response_model=list[FaceDetection])
async def identify_all_faces(file: UploadFile = File(...)):
    image_bytes = await file.read()
    detected = face_service.get_all_embeddings(image_bytes)
    if not detected:
        raise HTTPException(status_code=422, detail="No faces detected in the image.")

    results = []
    for index, face in enumerate(detected):
        matches = storage.find_matches(face["embedding"])
        results.append(FaceDetection(
            face_index=index,
            bbox=face["bbox"],
            matches=[
                FaceMatch(id=record["id"], name=record["name"], similarity=round(sim, 4))
                for record, sim in matches
            ],
        ))
    return results


@app.get("/faces", response_model=list[FaceRecord])
async def list_faces():
    return storage.get_all_faces()


@app.delete("/faces/{face_id}")
async def delete_face(face_id: str):
    deleted = storage.delete_face(face_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Face not found.")
    return {"message": "Face deleted successfully."}
