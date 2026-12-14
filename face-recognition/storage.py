import json
import os
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

DB_PATH = Path(os.environ.get("FACES_DB_PATH", Path(__file__).parent / "data" / "faces.json"))
_lock = threading.Lock()

SIMILARITY_THRESHOLD = 0.3


def _load() -> list[dict]:
    if not DB_PATH.exists():
        return []
    with open(DB_PATH) as f:
        return json.load(f)


def _save(records: list[dict]) -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(DB_PATH, "w") as f:
        json.dump(records, f, indent=2)


def add_face(name: str, embedding: np.ndarray) -> dict:
    norm = np.linalg.norm(embedding)
    if norm > 0:
        embedding = embedding / norm
    record = {
        "id": str(uuid.uuid4()),
        "name": name,
        "embedding": embedding.tolist(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    with _lock:
        records = _load()
        records.append(record)
        _save(records)
    return record


def get_all_faces() -> list[dict]:
    with _lock:
        return [
            {"id": r["id"], "name": r["name"], "created_at": r["created_at"]}
            for r in _load()
        ]


def delete_face(face_id: str) -> bool:
    with _lock:
        records = _load()
        new_records = [r for r in records if r["id"] != face_id]
        if len(new_records) == len(records):
            return False
        _save(new_records)
    return True


def find_best_match(
    embedding: np.ndarray,
) -> tuple[dict | None, float]:
    from face_service import face_service

    with _lock:
        records = _load()

    best_record = None
    best_sim = -1.0

    for record in records:
        stored = np.array(record["embedding"], dtype=np.float32)
        sim = face_service.cosine_similarity(embedding, stored)
        if sim > best_sim:
            best_sim = sim
            best_record = record

    if best_record is None or best_sim < SIMILARITY_THRESHOLD:
        return None, best_sim

    return best_record, best_sim


def find_matches(
    embedding: np.ndarray, threshold: float = SIMILARITY_THRESHOLD, top_k: int = 5
) -> list[tuple[dict, float]]:
    from face_service import face_service

    with _lock:
        records = _load()

    scored = []
    for record in records:
        stored = np.array(record["embedding"], dtype=np.float32)
        sim = face_service.cosine_similarity(embedding, stored)
        if sim >= threshold:
            scored.append((record, sim))

    scored.sort(key=lambda pair: pair[1], reverse=True)
    return scored[:top_k]


def search_faces(
    embedding: np.ndarray, top_k: int = 5
) -> list[tuple[dict, float]]:
    from face_service import face_service

    with _lock:
        records = _load()

    scored = []
    for record in records:
        stored = np.array(record["embedding"], dtype=np.float32)
        sim = face_service.cosine_similarity(embedding, stored)
        scored.append((record, sim))

    scored.sort(key=lambda pair: pair[1], reverse=True)
    return scored[:top_k]
