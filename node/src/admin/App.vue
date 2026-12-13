<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useSessionStore } from './stores/session.ts';

const session = useSessionStore();
const route = useRoute();
const year = new Date().getFullYear();
const avatar = '/images/spam-attack-900x900.avif';

const isDashboard = computed(() => route.name === 'dashboard');
const pageTitle = computed(() => (isDashboard.value ? 'Admin Panel' : 'Admin page'));
const pageTagline = computed(() => (isDashboard.value
    ? 'Manage all redirect links'
    : 'Manage your spam-protected link'));

// The public stylesheet styles the header by body class.
watch(() => route.name, (name) => {
    document.body.className = name === 'dashboard' ? 'admin-index' : 'admin';
}, { immediate: true });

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
    <header>
        <div class="wrapper">
            <div>
                <h1>{{ pageTitle }}</h1>
                <p class="subtitle">{{ pageTagline }}</p>

                <button v-if="isDashboard" type="button" class="button" @click="logout">Logout</button>
                <a v-else href="/" class="button">Back to Home Page</a>
            </div>
            <div class="img-col">
                <img
                    :src="avatar"
                    alt="Robot being attacked by human"
                    class="avatar"
                    width="450"
                    height="450"
                    fetchpriority="high"
                />
            </div>
        </div>
    </header>

    <main>
        <RouterView />
    </main>

    <footer>
        <div class="wrapper">
            <span>Copyright &copy; <a href="https://ryan.hellyer.kiwi/">Ryan Hellyer</a> {{ year }}</span>
            <ul>
                <li><a href="/">Home</a></li>
                <li><a href="/privacy-policy/" rel="nofollow">Privacy Policy</a></li>
                <li><a href="/legal-notice/" rel="nofollow">Legal Notice</a></li>
            </ul>
        </div>
    </footer>
</template>
