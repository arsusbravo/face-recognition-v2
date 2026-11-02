<template>
    <div class="client-card">
        <img v-if="client.photo_url" :src="client.photo_url" alt="" class="photo" />
        <div v-else class="photo photo-placeholder">?</div>
        <div class="info">
            <p class="name">{{ client.name }}</p>
            <p v-if="similarity !== undefined" class="similarity">{{ (similarity * 100).toFixed(1) }}% match</p>
        </div>
    </div>
</template>

<script>
export default {
    name: 'ClientCard',
    props: {
        client: { type: Object, required: true },
        similarity: { type: Number, default: undefined },
    },
};
</script>

<style scoped>
.client-card { display: flex; align-items: center; gap: 0.85rem; }
.photo { width: 4.5rem; height: 4.5rem; border-radius: 10px; object-fit: cover; }
.photo-placeholder {
    display: flex; align-items: center; justify-content: center;
    background: #e5e7eb; color: #9ca3af; font-size: 1.5rem;
}
.name { margin: 0; font-weight: 600; }
.similarity { margin: 0.15rem 0 0; font-size: 0.8rem; color: #16a34a; }
</style>
