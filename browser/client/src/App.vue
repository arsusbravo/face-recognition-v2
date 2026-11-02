<template>
    <div class="app-shell">
        <nav class="nav-bar">
            <span class="brand">Face Recognition</span>
            <div class="nav-links">
                <router-link to="/" class="nav-link">Search</router-link>
                <router-link to="/clients" class="nav-link">Clients</router-link>
            </div>
        </nav>
        <main class="app-main">
            <router-view />
        </main>
    </div>
</template>

<script setup>
</script>

<style>
body { background: #f3f4f6; color: #111827; }
.app-shell { min-height: 100vh; display: flex; flex-direction: column; }
.nav-bar {
    display: flex; align-items: center; justify-content: space-between;
    padding: 0.85rem 1.5rem; background: white; border-bottom: 1px solid #e5e7eb;
}
.brand { font-weight: 700; font-size: 1.05rem; }
.nav-links { display: flex; gap: 1.25rem; }
.nav-link { color: #4b5563; text-decoration: none; font-size: 0.9rem; }
.nav-link.router-link-exact-active { color: #2563eb; font-weight: 600; }
.app-main { flex: 1; padding: 1.5rem; max-width: 720px; width: 100%; margin: 0 auto; }
.card { background: white; border-radius: 12px; padding: 1.25rem; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
.hidden { display: none; }
</style>
