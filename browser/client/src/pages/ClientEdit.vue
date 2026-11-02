<template>
    <div class="client-edit" v-if="client">
        <div class="card">
            <h1 class="title">Edit Client</h1>
            <div class="field">
                <label for="name">Name</label>
                <input id="name" v-model="name" type="text" />
            </div>
            <button type="button" class="btn btn-primary" :disabled="saving" @click="saveName">
                {{ saving ? 'Saving...' : 'Save' }}
            </button>
            <p v-if="saveMessage" class="hint-text success-text">{{ saveMessage }}</p>
        </div>

        <div class="card">
            <h2 class="subtitle">Photo</h2>
            <PhotoCapture :current-photo-url="client.photo_url" @captured="onPhotoCaptured" />
        </div>

        <div class="card">
            <h2 class="subtitle">Payments</h2>
            <PaymentForm :client-id="client.id" @recorded="onPaymentRecorded" />
            <PaymentHistory ref="history" :client-id="client.id" />
        </div>
    </div>
    <p v-else-if="loading" class="hint-text">Loading...</p>
</template>

<script>
import PhotoCapture from '../components/PhotoCapture.vue';
import PaymentForm from '../components/PaymentForm.vue';
import PaymentHistory from '../components/PaymentHistory.vue';
import { getClient, updateClient, updateClientPhoto } from '../api/http.js';

export default {
    name: 'ClientEdit',
    components: { PhotoCapture, PaymentForm, PaymentHistory },
    props: {
        id: { type: [String, Number], required: true },
    },
    data() {
        return {
            client: null,
            name: '',
            loading: true,
            saving: false,
            saveMessage: null,
        };
    },
    created() {
        this.load();
    },
    watch: {
        id() {
            this.load();
        },
    },
    methods: {
        async load() {
            this.loading = true;
            this.client = await getClient(this.id);
            this.name = this.client.name;
            this.loading = false;
        },
        async saveName() {
            this.saving = true;
            this.saveMessage = null;
            try {
                this.client = await updateClient(this.id, { name: this.name });
                this.saveMessage = 'Saved.';
            } finally {
                this.saving = false;
            }
        },
        async onPhotoCaptured(file) {
            if (!file) return;
            this.client = await updateClientPhoto(this.id, file);
        },
        onPaymentRecorded() {
            this.$refs.history?.load();
        },
    },
};
</script>

<style scoped>
.client-edit { display: flex; flex-direction: column; gap: 1rem; }
.title { margin: 0 0 0.85rem; font-size: 1.25rem; }
.subtitle { margin: 0 0 0.85rem; font-size: 1.05rem; }
.field { display: flex; flex-direction: column; gap: 0.25rem; margin-bottom: 0.85rem; }
.field label { font-size: 0.75rem; color: #6b7280; }
.field input { padding: 0.55rem 0.7rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 0.9rem; }
.btn {
    padding: 0.55rem 1.1rem; border-radius: 8px; border: none;
    background: #2563eb; color: white; cursor: pointer; font-size: 0.9rem;
}
.btn:disabled { opacity: 0.6; cursor: not-allowed; }
.hint-text { font-size: 0.85rem; color: #6b7280; margin-top: 0.5rem; }
.success-text { color: #16a34a; }
</style>
