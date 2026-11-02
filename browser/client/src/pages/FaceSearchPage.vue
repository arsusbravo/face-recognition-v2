<template>
    <div class="face-search">
        <div class="card">
            <h1 class="title">Face Search</h1>
            <PhotoCapture ref="capture" auto-detect auto-start @captured="onCaptured">
                <template #preview-actions>
                    <button type="button" class="btn btn-primary flex-1" @click="resumeScanning">Scan</button>
                </template>
            </PhotoCapture>
            <p v-if="error" class="error-text">{{ error }}</p>
            <p v-if="searching" class="hint-text">Searching...</p>
        </div>

        <div v-if="result" class="card result-card">
            <canvas v-show="result.faces.length > 0" ref="overlay" class="overlay-canvas"></canvas>

            <template v-if="result.newClient">
                <p class="hint-text success-text">No match — automatically saved as "{{ result.newClient.name }}".</p>
            </template>

            <template v-else-if="result.faces.length === 0">
                <p class="hint-text">No recognized faces in this frame.</p>
            </template>

            <template v-else>
                <div v-for="face in result.faces" :key="face.face_index" class="face-panel">
                    <h2 class="subtitle">{{ activeCandidate(face).client.name }}</h2>
                    <ClientCard :client="activeCandidate(face).client" :similarity="activeCandidate(face).similarity" />
                    <div class="payment-section">
                        <PaymentForm :client-id="activeCandidate(face).client.id" @recorded="onPaymentRecorded(face.face_index)" />
                        <PaymentHistory :ref="(el) => setHistoryRef(face.face_index, el)" :client-id="activeCandidate(face).client.id" />
                    </div>
                    <router-link :to="`/clients/${activeCandidate(face).client.id}`" class="edit-link">Edit client details</router-link>

                    <div v-if="otherCandidates(face).length" class="other-matches">
                        <h3 class="subtitle-small">Other possible matches</h3>
                        <ul class="candidate-list">
                            <li v-for="c in otherCandidates(face)" :key="c.client.id" class="candidate-row">
                                <span>{{ c.client.name }} — {{ (c.similarity * 100).toFixed(1) }}%</span>
                                <button type="button" class="link-btn" @click="selectCandidate(face, c)">Select</button>
                            </li>
                        </ul>
                    </div>
                </div>
            </template>
        </div>
    </div>
</template>

<script>
import PhotoCapture from '../components/PhotoCapture.vue';
import PaymentForm from '../components/PaymentForm.vue';
import PaymentHistory from '../components/PaymentHistory.vue';
import ClientCard from '../components/ClientCard.vue';
import { searchFace } from '../api/http.js';

export default {
    name: 'FaceSearchPage',
    components: { PhotoCapture, PaymentForm, PaymentHistory, ClientCard },
    data() {
        return {
            searching: false,
            error: null,
            result: null,
            photoFile: null,
            activeCandidateByFace: {},
            historyRefs: {},
        };
    },
    methods: {
        activeCandidate(face) {
            const override = this.activeCandidateByFace[face.face_index];
            if (override) return override;
            return { client: face.client, similarity: face.similarity };
        },
        otherCandidates(face) {
            const active = this.activeCandidate(face);
            const all = [{ client: face.client, similarity: face.similarity }, ...face.otherCandidates];
            return all.filter((c) => c.client.id !== active.client.id);
        },
        async onCaptured(file) {
            if (!file) {
                // Retake clicked inside PhotoCapture — clear any stale result
                // from the previous capture along with it.
                this.result = null;
                this.error = null;
                this.photoFile = null;
                this.activeCandidateByFace = {};
                this.historyRefs = {};
                return;
            }
            this.error = null;
            this.result = null;
            this.photoFile = file;
            this.activeCandidateByFace = {};
            this.historyRefs = {};
            this.searching = true;
            try {
                this.result = await searchFace(file);
                await this.$nextTick();
                this.drawOverlay();
            } catch (err) {
                this.error = err.message;
            } finally {
                this.searching = false;
            }
        },
        selectCandidate(face, candidate) {
            this.activeCandidateByFace = { ...this.activeCandidateByFace, [face.face_index]: candidate };
            this.$nextTick(() => this.drawOverlay());
        },
        async drawOverlay() {
            if (!this.result || !this.photoFile || this.result.faces.length === 0) return;
            const canvas = this.$refs.overlay;
            if (!canvas) return;

            const bitmap = await createImageBitmap(this.photoFile);
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(bitmap, 0, 0);

            ctx.lineWidth = 3;
            ctx.font = '16px sans-serif';
            ctx.textBaseline = 'bottom';
            for (const face of this.result.faces) {
                const [x1, y1, x2, y2] = face.bbox;
                const label = this.activeCandidate(face).client.name;
                ctx.strokeStyle = '#22c55e';
                ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
                const labelWidth = ctx.measureText(label).width + 10;
                ctx.fillStyle = '#22c55e';
                ctx.fillRect(x1, Math.max(0, y1 - 22), labelWidth, 22);
                ctx.fillStyle = 'white';
                ctx.fillText(label, x1 + 5, Math.max(20, y1 - 4));
            }
        },
        setHistoryRef(faceIndex, el) {
            if (el) this.historyRefs[faceIndex] = el;
        },
        onPaymentRecorded(faceIndex) {
            this.historyRefs[faceIndex]?.load();
        },
        resumeScanning() {
            this.result = null;
            this.error = null;
            this.photoFile = null;
            this.activeCandidateByFace = {};
            this.historyRefs = {};
            this.$refs.capture?.restart();
        },
    },
};
</script>

<style scoped>
.face-search { display: flex; flex-direction: column; gap: 1rem; }
.title { margin: 0 0 1rem; font-size: 1.25rem; }
.subtitle { margin: 0 0 0.75rem; font-size: 1.05rem; }
.subtitle-small { margin: 0.5rem 0; font-size: 0.9rem; color: #4b5563; }
.result-card { display: flex; flex-direction: column; gap: 1rem; }
.overlay-canvas { width: 100%; height: auto; display: block; border-radius: 8px; }
.face-panel { display: flex; flex-direction: column; gap: 0.75rem; padding-top: 1rem; border-top: 1px solid #e5e7eb; }
.face-panel:first-of-type { border-top: none; padding-top: 0; }
.payment-section { display: flex; flex-direction: column; gap: 0.75rem; }
.error-text { color: #ef4444; font-size: 0.85rem; }
.hint-text { color: #6b7280; font-size: 0.9rem; }
.success-text { color: #16a34a; }
.edit-link { font-size: 0.85rem; color: #2563eb; }
.candidate-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.35rem; }
.candidate-row { display: flex; justify-content: space-between; align-items: center; font-size: 0.85rem; }
.link-btn { background: none; border: none; color: #2563eb; cursor: pointer; font-size: 0.85rem; padding: 0; }
.flex-1 { flex: 1; }
.btn { padding: 0.5rem 1rem; border-radius: 8px; border: 1px solid transparent; cursor: pointer; font-size: 0.9rem; }
.btn-primary { background: #2563eb; color: white; }
</style>
