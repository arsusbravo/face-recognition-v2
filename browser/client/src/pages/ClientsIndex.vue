<template>
    <div class="clients-index">
        <div class="card">
            <h1 class="title">Clients</h1>
            <input
                v-model="search"
                type="search"
                placeholder="Search by name..."
                class="search-input"
                @input="debouncedLoad"
            />
        </div>

        <div class="card">
            <p v-if="loading" class="hint-text">Loading...</p>
            <p v-else-if="clients.length === 0" class="hint-text">No clients found.</p>
            <ul v-else class="client-list">
                <li v-for="client in clients" :key="client.id" class="client-row">
                    <router-link :to="`/clients/${client.id}`" class="client-link">
                        <img v-if="client.photo_url" :src="client.photo_url" alt="" class="thumb" />
                        <div v-else class="thumb thumb-placeholder">?</div>
                        <div class="client-info">
                            <span class="name">{{ client.name }}</span>
                            <span class="date">Added {{ formatDate(client.created_at) }}</span>
                        </div>
                    </router-link>
                    <button type="button" class="delete-btn" @click="remove(client)">Delete</button>
                </li>
            </ul>
        </div>
    </div>
</template>

<script>
import { listClients, deleteClient } from '../api/http.js';

export default {
    name: 'ClientsIndex',
    data() {
        return { clients: [], loading: true, search: '', debounceTimer: null };
    },
    created() {
        this.load();
    },
    methods: {
        async load() {
            this.loading = true;
            try {
                this.clients = await listClients(this.search);
            } finally {
                this.loading = false;
            }
        },
        debouncedLoad() {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = setTimeout(() => this.load(), 250);
        },
        async remove(client) {
            if (!confirm(`Delete ${client.name}? This cannot be undone.`)) return;
            await deleteClient(client.id);
            await this.load();
        },
        formatDate(iso) {
            return new Date(iso).toLocaleDateString();
        },
    },
};
</script>

<style scoped>
.clients-index { display: flex; flex-direction: column; gap: 1rem; }
.title { margin: 0 0 0.85rem; font-size: 1.25rem; }
.search-input {
    width: 100%; padding: 0.6rem 0.8rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 0.9rem;
}
.client-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.5rem; }
.client-row { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
.client-link { display: flex; align-items: center; gap: 0.75rem; text-decoration: none; color: inherit; flex: 1; min-width: 0; }
.thumb { width: 3rem; height: 3rem; border-radius: 8px; object-fit: cover; flex-shrink: 0; }
.thumb-placeholder { display: flex; align-items: center; justify-content: center; background: #e5e7eb; color: #9ca3af; }
.client-info { display: flex; flex-direction: column; min-width: 0; }
.name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.date { font-size: 0.75rem; color: #9ca3af; }
.delete-btn {
    background: none; border: 1px solid #fca5a5; color: #ef4444;
    padding: 0.35rem 0.7rem; border-radius: 6px; cursor: pointer; font-size: 0.8rem; flex-shrink: 0;
}
.hint-text { color: #6b7280; font-size: 0.9rem; }
</style>
