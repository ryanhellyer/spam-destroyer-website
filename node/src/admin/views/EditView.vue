<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ApiError } from '../../shared/api.ts';
import { copyText } from '../../shared/clipboard.ts';
import type { Link } from '../../shared/types.ts';
import { useLinksStore } from '../stores/links.ts';

const route = useRoute();
const links = useLinksStore();

const hash = computed(() => String(route.params.hash));
const link = ref<Link | null>(null);
const loading = ref(true);
const notFound = ref(false);
const from = ref('');
const to = ref('');
const email = ref('');
const messages = ref<Record<string, string>>({});
const error = ref<string | null>(null);
const saving = ref(false);
const saved = ref(false);
const copied = ref(false);
const availability = ref<'idle' | 'checking' | 'available' | 'taken'>('idle');

let timer: number | undefined;

const created = computed(() => route.query.created === '1');
const base = window.location.origin;
const preview = computed(() => `${base}/check/${from.value}`);
const adminUrl = computed(() => `${base}/admin/${hash.value}`);

onMounted(() => {
    void load();
});

watch(from, () => {
    window.clearTimeout(timer);
    availability.value = 'idle';
    timer = window.setTimeout(() => void checkSlug(), 400);
});

async function load(): Promise<void> {

    loading.value = true;
    notFound.value = false;
    error.value = null;

    try {
        const loaded = await links.get(hash.value);
        link.value = loaded;
        from.value = loaded.slug;
        to.value = loaded.url;
        email.value = loaded.email ?? '';
    } catch (cause) {
        if (cause instanceof ApiError && cause.status === 404) {
            notFound.value = true;
        } else {
            error.value = 'Could not load this link.';
        }
    } finally {
        loading.value = false;
    }
}

async function checkSlug(): Promise<void> {

    if (!from.value) {
        availability.value = 'idle';

        return;
    }

    availability.value = 'checking';

    try {
        const result = await links.slugAvailable(from.value, hash.value);
        availability.value = result.available ? 'available' : 'taken';
    } catch {
        availability.value = 'idle';
    }
}

async function save(): Promise<void> {

    saving.value = true;
    saved.value = false;
    messages.value = {};
    error.value = null;

    try {
        const updated = await links.save(hash.value, {
            from: from.value,
            to: to.value,
            email: email.value
        });

        link.value = updated;
        from.value = updated.slug;
        to.value = updated.url;
        email.value = updated.email ?? '';
        saved.value = true;
    } catch (cause) {
        if (cause instanceof ApiError) {
            messages.value = cause.messages;

            if (Object.keys(cause.messages).length === 0) {
                error.value = `Could not save (${cause.status}).`;
            }
        } else {
            error.value = 'Could not save this link.';
        }
    } finally {
        saving.value = false;
    }
}

async function copyAdmin(): Promise<void> {

    if (!(await copyText(adminUrl.value))) {
        return;
    }

    copied.value = true;
    window.setTimeout(() => { copied.value = false; }, 1200);
}
</script>

<template>
    <p class="eyebrow">Link</p>
    <h1>Edit link</h1>

    <p v-if="loading" class="muted">Loading…</p>
    <p v-else-if="notFound" class="empty">
        This link does not exist. <RouterLink to="/">Back to the dashboard</RouterLink>
    </p>

    <template v-else-if="link">
        <p v-if="created" class="success">Redirect created successfully!</p>
        <p v-if="saved" class="success">Link updated successfully.</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>

        <form class="form" @submit.prevent="save">
            <label>
                Your spam-protected link
                <span class="row">
                    <span class="muted">{{ base }}/check/</span>
                    <input v-model="from" type="text" name="from" maxlength="255" required pattern="[a-zA-Z0-9_\-]+">
                </span>
                <span v-if="availability === 'checking'" class="hint">Checking…</span>
                <span v-else-if="availability === 'taken'" class="field-error">That link is already taken.</span>
                <span v-else-if="availability === 'available'" class="hint">Available.</span>
                <span v-if="messages.from" class="field-error">{{ messages.from }}</span>
            </label>

            <p class="preview">
                <a :href="preview" target="_blank" rel="noopener">{{ preview }}</a>
            </p>

            <label>
                Destination URL
                <input v-model="to" type="url" name="to" required>
                <span v-if="messages.to" class="field-error">{{ messages.to }}</span>
            </label>

            <label>
                Email (optional)
                <input v-model="email" type="email" name="email">
                <span v-if="messages.email" class="field-error">{{ messages.email }}</span>
            </label>

            <div class="row">
                <button class="primary" type="submit" :disabled="saving || availability === 'taken'">
                    {{ saving ? 'Saving…' : 'Save changes' }}
                </button>
                <RouterLink class="button" to="/">Back to dashboard</RouterLink>
            </div>
        </form>

        <div class="stats">
            <p>Your link has been loaded <strong>{{ link.totalHits }}</strong> times.</p>
            <p class="muted">Admin URL</p>
            <div class="row">
                <code>{{ adminUrl }}</code>
                <button type="button" @click="copyAdmin">{{ copied ? 'Copied' : 'Copy' }}</button>
            </div>
        </div>
    </template>
</template>
