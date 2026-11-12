<template>
    <div class="capture">
        <!-- Preview -->
        <div v-if="mode === 'preview'" class="capture-preview">
            <div class="preview-frame">
                <img :src="previewUrl" alt="Captured photo" class="preview-image" />
                <div class="preview-badge">Photo ready</div>
            </div>
            <div class="capture-actions">
                <slot name="preview-actions"></slot>
                <button type="button" @click="retake" class="btn btn-secondary flex-1">Retake</button>
            </div>
        </div>

        <!-- Webcam live -->
        <div v-else-if="mode === 'webcam'" class="capture-webcam">
            <div class="video-frame">
                <video ref="video" autoplay playsinline class="video-el"></video>
                <canvas ref="canvas" class="hidden"></canvas>
                <button
                    v-if="devices.length > 1"
                    type="button"
                    class="switch-camera-btn"
                    aria-label="Switch camera"
                    @click="cycleCamera"
                >
                    &#8635;
                </button>
            </div>
            <p v-if="autoDetect" class="status-text">
                {{ faceDetected ? 'Face detected — capturing...' : (frameBlurry ? 'Hold still...' : 'Looking for a face...') }}
            </p>
            <div class="capture-actions">
                <button type="button" @click="captureFrame" class="btn btn-primary flex-1">Capture</button>
                <button type="button" @click="cancelWebcam" class="btn btn-secondary">Cancel</button>
            </div>
        </div>

        <!-- Idle: choose method -->
        <div v-else class="capture-idle">
            <div v-if="currentPhotoUrl" class="current-photo">
                <p class="hint-text">Current photo:</p>
                <img :src="currentPhotoUrl" alt="Current photo" class="current-photo-img" />
            </div>
            <p class="hint-text">{{ currentPhotoUrl ? 'Update photo' : 'Add a photo' }}</p>
            <div class="idle-actions">
                <button type="button" @click="startWebcam" class="btn btn-secondary">Camera</button>
                <label class="btn btn-secondary file-label">
                    Upload File
                    <input type="file" accept="image/*" class="hidden" @change="onFileSelected" />
                </label>
            </div>
            <p v-if="webcamError" class="error-text">{{ webcamError }}</p>
        </div>
    </div>
</template>

<script>
import { markRaw } from 'vue';

// MediaPipe's WASM runtime writes its own INFO/WARNING lines straight to the
// console during graph init/inference/teardown. Mute the console for the
// duration of these calls only.
const consoleMethods = ['log', 'info', 'warn', 'error', 'debug'];

const BLUR_THRESHOLD = 60;
const MIN_FACE_CONFIDENCE = 0.8;
const REQUIRED_STABLE_TICKS = 3; // ~300ms of consecutive good frames (100ms tick) before capturing
const DETECT_INTERVAL_MS = 100;

// The detector (WASM + model download) is the slowest part of startup, so it
// is created once, shared, and kept alive between captures.
let detectorPromise = null;

function loadDetector() {
    if (!detectorPromise) {
        detectorPromise = (async () => {
            const { FaceDetector, FilesetResolver } = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/+esm');

            const vision = await FilesetResolver.forVisionTasks(
                'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm'
            );

            return markRaw(await withSilencedConsoleAsync(() => FaceDetector.createFromOptions(vision, {
                baseOptions: {
                    modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
                    delegate: 'CPU',
                },
                runningMode: 'VIDEO',
            })));
        })().catch((err) => {
            detectorPromise = null;
            throw err;
        });
    }
    return detectorPromise;
}

function computeBlurScore(video, boundingBox) {
    const W = 160, H = 120;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (boundingBox) {
        ctx.drawImage(
            video,
            boundingBox.originX, boundingBox.originY,
            boundingBox.width, boundingBox.height,
            0, 0, W, H,
        );
    } else {
        ctx.drawImage(video, 0, 0, W, H);
    }
    const { data } = ctx.getImageData(0, 0, W, H);
    const gray = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
        gray[i] = (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
    }
    let sum = 0, sumSq = 0, n = 0;
    for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
            const v = Math.abs(
                -4 * gray[y * W + x]
                + gray[(y - 1) * W + x] + gray[(y + 1) * W + x]
                + gray[y * W + (x - 1)] + gray[y * W + (x + 1)]
            );
            sum += v; sumSq += v * v; n++;
        }
    }
    const mean = sum / n;
    return sumSq / n - mean * mean;
}

function withSilencedConsole(fn) {
    const original = {};
    for (const method of consoleMethods) {
        original[method] = console[method];
        console[method] = () => {};
    }
    try {
        return fn();
    } finally {
        for (const method of consoleMethods) {
            console[method] = original[method];
        }
    }
}

async function withSilencedConsoleAsync(fn) {
    const original = {};
    for (const method of consoleMethods) {
        original[method] = console[method];
        console[method] = () => {};
    }
    try {
        return await fn();
    } finally {
        for (const method of consoleMethods) {
            console[method] = original[method];
        }
    }
}

export default {
    name: 'PhotoCapture',
    emits: ['captured'],
    props: {
        currentPhotoUrl: { type: String, default: null },
        autoDetect: { type: Boolean, default: false },
        autoStart: { type: Boolean, default: false },
    },
    data() {
        return {
            mode: 'idle',
            stream: null,
            previewUrl: null,
            webcamError: null,
            faceDetected: false,
            frameBlurry: false,
            detector: null,
            detectTimer: null,
            stableTicks: 0,
            devices: [],
            selectedDeviceId: null,
        };
    },
    mounted() {
        // Start downloading the detector while the camera is still opening.
        if (this.autoDetect) loadDetector().catch(() => {});
        if (this.autoStart) {
            this.startWebcam();
        } else {
            this.loadDevices();
        }
    },
    methods: {
        async startWebcam() {
            this.webcamError = null;
            try {
                const videoConstraints = this.selectedDeviceId
                    ? { deviceId: { exact: this.selectedDeviceId }, width: { ideal: 640 }, height: { ideal: 480 } }
                    : { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } };

                this.stream = await navigator.mediaDevices.getUserMedia({
                    video: videoConstraints,
                    audio: false,
                });
                this.mode = 'webcam';
                await this.$nextTick();
                this.$refs.video.srcObject = this.stream;

                const actualDeviceId = this.stream.getVideoTracks()[0]?.getSettings()?.deviceId;
                if (actualDeviceId) this.selectedDeviceId = actualDeviceId;
                this.loadDevices();

                if (this.autoDetect) {
                    await this.startFaceDetection();
                }
            } catch (err) {
                this.webcamError = 'Could not access camera. Please allow camera permissions or upload a file instead.';
            }
        },

        async loadDevices() {
            try {
                const all = await navigator.mediaDevices.enumerateDevices();
                const videoInputs = all.filter((d) => d.kind === 'videoinput' && d.deviceId);
                // Before camera permission is granted, some browsers return
                // every camera with the same blank deviceId — that's not a
                // real device list, so don't let it overwrite a good one.
                const distinctIds = new Set(videoInputs.map((d) => d.deviceId)).size;
                if (distinctIds === videoInputs.length) {
                    this.devices = videoInputs;
                }
            } catch {
                // leave the existing device list untouched on failure
            }
        },

        async switchToDevice(deviceId) {
            if (!deviceId || deviceId === this.selectedDeviceId) return;
            this.stopFaceDetection();
            this.stopStream();
            this.selectedDeviceId = deviceId;
            await this.startWebcam();
        },

        cycleCamera() {
            if (this.devices.length < 2) return;
            const currentIndex = this.devices.findIndex((d) => d.deviceId === this.selectedDeviceId);
            const nextIndex = (currentIndex + 1) % this.devices.length;
            this.switchToDevice(this.devices[nextIndex].deviceId);
        },

        async startFaceDetection() {
            this.faceDetected = false;
            this.frameBlurry = false;

            try {
                this.detector = await loadDetector();

                this.stableTicks = 0;
                this.detectTimer = setInterval(() => {
                    const video = this.$refs.video;
                    if (!video || video.readyState < 2 || !this.detector) return;

                    try {
                        const result = withSilencedConsole(() => this.detector.detectForVideo(video, performance.now()));
                        const detection = result.detections[0];
                        const confidence = detection?.categories?.[0]?.score ?? 0;
                        if (detection && confidence >= MIN_FACE_CONFIDENCE) {
                            const box = detection.boundingBox;
                            if (computeBlurScore(video, box) >= BLUR_THRESHOLD) {
                                this.frameBlurry = false;
                                this.faceDetected = true;
                                this.stableTicks += 1;
                                // Require the face to hold steady for a stretch of
                                // consecutive good frames, not just one instant —
                                // capturing on the first passing frame produced
                                // inconsistent, sometimes-mid-motion photos whose
                                // embeddings didn't reliably match the same person
                                // on a later re-scan.
                                if (this.stableTicks >= REQUIRED_STABLE_TICKS) {
                                    this.captureFrame();
                                }
                            } else {
                                this.frameBlurry = true;
                                this.faceDetected = false;
                                this.stableTicks = 0;
                            }
                        } else {
                            this.frameBlurry = false;
                            this.faceDetected = false;
                            this.stableTicks = 0;
                        }
                    } catch (err) {
                        console.error('Face detection tick failed:', err);
                        this.stopFaceDetection();
                    }
                }, DETECT_INTERVAL_MS);
            } catch (err) {
                console.error('Face detector setup failed:', err);
                this.stopFaceDetection();
            }
        },

        stopFaceDetection() {
            clearInterval(this.detectTimer);
            this.detectTimer = null;
            this.detector = null;
        },

        captureFrame() {
            this.stopFaceDetection();

            const video = this.$refs.video;
            const canvas = this.$refs.canvas;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            canvas.getContext('2d').drawImage(video, 0, 0);

            canvas.toBlob((blob) => {
                const file = new File([blob], 'webcam-capture.jpg', { type: 'image/jpeg' });
                this.previewUrl = URL.createObjectURL(blob);
                this.mode = 'preview';
                this.$emit('captured', file);
                this.stopStream();
            }, 'image/jpeg', 0.92);
        },

        cancelWebcam() {
            this.stopFaceDetection();
            this.stopStream();
            this.mode = 'idle';
        },

        stopStream() {
            this.stream?.getTracks().forEach((t) => t.stop());
            this.stream = null;
        },

        onFileSelected(event) {
            const file = event.target.files[0];
            if (!file) return;
            if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
            this.previewUrl = URL.createObjectURL(file);
            this.mode = 'preview';
            this.$emit('captured', file);
            event.target.value = '';
        },

        retake() {
            if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
            this.previewUrl = null;
            this.mode = 'idle';
            this.$emit('captured', null);
        },

        restart() {
            this.stopFaceDetection();
            this.stopStream();
            if (this.previewUrl) {
                URL.revokeObjectURL(this.previewUrl);
                this.previewUrl = null;
            }
            this.faceDetected = false;
            this.frameBlurry = false;
            this.$emit('captured', null);
            this.startWebcam();
        },
    },

    beforeUnmount() {
        this.stopFaceDetection();
        this.stopStream();
        if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    },
};
</script>

<style scoped>
.capture {
    border: 2px dashed var(--border-color, #d1d5db);
    border-radius: 12px;
    background: var(--bg-subtle, #f9fafb);
    padding: 1rem;
}
.capture-preview, .capture-webcam, .capture-idle { display: flex; flex-direction: column; gap: 0.75rem; }
.preview-frame { position: relative; }
.preview-image { width: 100%; max-height: 18rem; object-fit: contain; border-radius: 8px; }
.preview-badge {
    position: absolute; top: 0.5rem; right: 0.5rem;
    background: #22c55e; color: white; font-size: 0.75rem;
    padding: 0.15rem 0.6rem; border-radius: 999px;
}
.video-frame { position: relative; border-radius: 8px; overflow: hidden; background: black; }
.video-el { width: 100%; max-height: 18rem; object-fit: contain; display: block; }
.switch-camera-btn {
    position: absolute; top: 0.5rem; right: 0.5rem;
    height: 2.25rem; width: 2.25rem; border-radius: 999px;
    background: rgba(0, 0, 0, 0.5); color: white; border: none; cursor: pointer;
    font-size: 1.1rem;
}
.status-text { font-size: 0.75rem; text-align: center; color: #6b7280; }
.capture-actions { display: flex; gap: 0.5rem; }
.flex-1 { flex: 1; }
.btn {
    padding: 0.5rem 1rem; border-radius: 8px; border: 1px solid transparent;
    cursor: pointer; font-size: 0.9rem;
}
.btn-primary { background: #2563eb; color: white; }
.btn-secondary { background: white; color: #374151; border-color: #d1d5db; }
.idle-actions { display: flex; gap: 0.75rem; justify-content: center; }
.file-label { cursor: pointer; }
.hint-text { font-size: 0.85rem; color: #6b7280; text-align: center; }
.error-text { font-size: 0.75rem; color: #ef4444; text-align: center; }
.current-photo { display: flex; flex-direction: column; align-items: center; gap: 0.35rem; }
.current-photo-img { height: 6rem; width: 6rem; object-fit: cover; border-radius: 8px; border: 1px solid #e5e7eb; }
.hidden { display: none; }
</style>
