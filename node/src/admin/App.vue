<script setup lang="ts">
import { useSessionStore } from './stores/session.ts';

const session = useSessionStore();

async function logout(): Promise<void> {

    await fetch('/logout', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        credentials: 'same-origin'
    });

    session.clear();
    window.location.assign('/login');
}
</script>

<template>
    <header class="admin-header">
        <RouterLink class="brand" to="/">Spam Destroyer <span>Admin</span></RouterLink>

        <nav aria-label="Admin">
            <RouterLink to="/">Dashboard</RouterLink>
        </nav>

        <div class="session">
            <span v-if="session.user">Signed in as <strong>{{ session.user.email }}</strong></span>
            <button v-if="session.user" type="button" @click="logout">Log out</button>
            <a v-else href="/login">Log in</a>
        </div>
    </header>

    <main class="admin-main">
        <RouterView />
    </main>
</template>
