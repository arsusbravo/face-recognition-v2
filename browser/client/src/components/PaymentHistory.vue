<template>
    <div class="payment-history">
        <p v-if="loading" class="hint-text">Loading payments...</p>
        <p v-else-if="payments.length === 0" class="hint-text">No payments recorded yet.</p>
        <ul v-else class="payment-list">
            <li v-for="payment in payments" :key="payment.id" class="payment-row">
                <span class="amount">{{ formatAmount(payment.amount) }}</span>
                <span class="notes">{{ payment.notes || '—' }}</span>
                <span class="date">{{ formatDate(payment.created_at) }}</span>
            </li>
        </ul>
    </div>
</template>

<script>
import { listPayments } from '../api/http.js';

const currencyFormatter = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
});

export default {
    name: 'PaymentHistory',
    props: {
        clientId: { type: [Number, String], required: true },
    },
    data() {
        return { payments: [], loading: true };
    },
    watch: {
        clientId: { immediate: true, handler() { this.load(); } },
    },
    methods: {
        async load() {
            this.loading = true;
            try {
                this.payments = await listPayments(this.clientId);
            } finally {
                this.loading = false;
            }
        },
        formatDate(iso) {
            return new Date(iso).toLocaleString();
        },
        formatAmount(amount) {
            return currencyFormatter.format(amount);
        },
    },
    expose: ['load'],
};
</script>

<style scoped>
.payment-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.4rem; }
.payment-row {
    display: grid; grid-template-columns: 7rem 1fr auto; gap: 0.75rem; align-items: center;
    padding: 0.5rem 0.65rem; background: #f9fafb; border-radius: 8px; font-size: 0.85rem;
}
.amount { font-weight: 600; }
.notes { color: #4b5563; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.date { color: #9ca3af; font-size: 0.75rem; white-space: nowrap; }
.hint-text { font-size: 0.85rem; color: #6b7280; }
</style>
