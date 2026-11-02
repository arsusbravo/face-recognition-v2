import cv2
import numpy as np
import insightface
from insightface.app import FaceAnalysis

MIN_DET_SCORE = 0.6        # InsightFace detection confidence (0–1); below this = blurry/occluded/extreme angle
MIN_FACE_AREA_RATIO = 0.01 # face bounding box must cover at least 1% of the image; below this = too far away


class FaceService:
    def __init__(self):
        self._app = FaceAnalysis(name="buffalo_l", providers=["CPUExecutionProvider"])
        self._app.prepare(ctx_id=0, det_size=(640, 640))

    def get_embedding(self, image_bytes: bytes) -> np.ndarray | None:
        arr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            return None
        faces = self._app.get(img)
        if not faces:
            return None
        face = faces[0]

        # Quality gates: reject low-confidence detections and faces that are too small in frame
        h, w = img.shape[:2]
        bbox = face.bbox  # [x1, y1, x2, y2]
        face_area = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1])
        if face.det_score < MIN_DET_SCORE or face_area < (w * h * MIN_FACE_AREA_RATIO):
            return None

        return face.normed_embedding

    def get_all_embeddings(self, image_bytes: bytes) -> list[dict]:
        arr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            return []
        faces = self._app.get(img)
        if not faces:
            return []

        h, w = img.shape[:2]
        result = []
        for face in faces:
            bbox = face.bbox
            face_area = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1])
            if face.det_score < MIN_DET_SCORE or face_area < (w * h * MIN_FACE_AREA_RATIO):
                continue
            result.append({"embedding": face.normed_embedding, "bbox": bbox.tolist()})
        return result

    def cosine_similarity(self, a: np.ndarray, b: np.ndarray) -> float:
        norm_a = np.linalg.norm(a)
        norm_b = np.linalg.norm(b)
        if norm_a == 0 or norm_b == 0:
            return 0.0
        return float(np.dot(a, b) / (norm_a * norm_b))


face_service = FaceService()
