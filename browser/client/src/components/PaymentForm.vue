<template>
    <form class="payment-form" @submit.prevent="submit">
        <div class="field">
            <label for="amount">Amount (Rp)</label>
            <input id="amount" v-model="amount" type="number" step="1" min="1" required placeholder="0" />
        </div>
        <div class="field">
            <label for="notes">Notes</label>
            <input id="notes" v-model="notes" type="text" placeholder="Optional note" />
        </div>
        <button type="submit" class="btn btn-primary" :disabled="submitting">
            {{ submitting ? 'Recording...' : 'Record Payment' }}
        </button>
        <p v-if="error" class="error-text">{{ error }}</p>
    </form>
</template>

<script>
import { createPayment } from '../api/http.js';

export default {
    name: 'PaymentForm',
    props: {
        clientId: { type: [Number, String], required: true },
    },
    emits: ['recorded'],
    data() {
        return {
            amount: '',
            notes: '',
            submitting: false,
            error: null,
        };
    },
    methods: {
        async submit() {
            this.error = null;
            const amountValue = Number(this.amount);
            if (!Number.isFinite(amountValue) || amountValue < 1) {
                this.error = 'Enter a valid amount.';
                return;
            }
            this.submitting = true;
            try {
                const payment = await createPayment(this.clientId, amountValue, this.notes || null);
                this.amount = '';
                this.notes = '';
                this.$emit('recorded', payment);
            } catch (err) {
                this.error = err.message;
            } finally {
                this.submitting = false;
            }
        },
    },
};
</script>

<style scoped>
.payment-form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
.field { display: flex; flex-direction: column; gap: 0.25rem; }
.field label { font-size: 0.75rem; color: #6b7280; }
.field input {
    padding: 0.5rem 0.65rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 0.9rem;
}
.btn {
    padding: 0.55rem 1.1rem; border-radius: 8px; border: none;
    background: #2563eb; color: white; cursor: pointer; font-size: 0.9rem;
}
.btn:disabled { opacity: 0.6; cursor: not-allowed; }
.error-text { width: 100%; font-size: 0.8rem; color: #ef4444; }
</style>
