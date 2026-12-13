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
const copiedSlug = ref(false);
const copiedAdmin = ref(false);
const availability = ref<'idle' | 'checking' | 'available' | 'taken'>('idle');

let timer: number | undefined;

const created = computed(() => route.query.created === '1');
const base = window.location.origin;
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

async function copySlug(): Promise<void> {

    if (!(await copyText(`${base}/check/${from.value}`))) {
        return;
    }

    copiedSlug.value = true;
    window.setTimeout(() => { copiedSlug.value = false; }, 1200);
}

async function copyAdmin(): Promise<void> {

    if (!(await copyText(adminUrl.value))) {
        return;
    }

    copiedAdmin.value = true;
    window.setTimeout(() => { copiedAdmin.value = false; }, 1200);
}
</script>

<template>
    <section class="primary">
        <div class="wrapper">
            <p v-if="loading">Loading…</p>

            <template v-else-if="notFound">
                <p>This link does not exist. <a href="/">Back to Home Page</a></p>
            </template>

            <template v-else-if="link">
                <div v-if="created" class="success">
                    Redirect created successfully!
                </div>
                <div v-if="saved" class="success">
                    Link updated successfully.
                </div>
                <p v-if="error" class="inline-error" role="alert">{{ error }}</p>

                <form class="wide" @submit.prevent="save">
                    <p>
                        <label for="from">Your spam-protected link:</label>
                        <span class="from-wrapper">
                            <span id="from-prefix">{{ base }}/check/</span>
                            <input
                                id="from"
                                v-model="from"
                                type="text"
                                name="from"
                                maxlength="255"
                                required
                                pattern="[a-zA-Z0-9_\-]+"
                            >
                            <button type="button" class="copy-button" @click="copySlug">
                                {{ copiedSlug ? 'Copied!' : 'Copy' }}
                            </button>
                        </span>
                        <span v-if="availability === 'checking'" class="hint">Checking…</span>
                        <span v-else-if="availability === 'taken'" class="inline-error">That link is already taken.</span>
                        <span v-else-if="availability === 'available'" class="hint">Available.</span>
                        <span v-if="messages.from" class="inline-error">{{ messages.from }}</span>
                    </p>

                    <p>
                        <label for="to">To (destination URL)</label>
                        <input id="to" v-model="to" type="url" name="to" required>
                        <span v-if="messages.to" class="inline-error">{{ messages.to }}</span>
                    </p>

                    <label>Admin URL - Save this private URL to edit your link later!</label>
                    <p>
                        <input type="text" id="admin-url" :value="adminUrl" readonly>
                        <button type="button" class="copy-button" @click="copyAdmin">
                            {{ copiedAdmin ? 'Copied!' : 'Copy' }}
                        </button>
                    </p>

                    <p>
                        <label for="email">Email (optional - allows us to contact you if anything changes with your URL)</label>
                        <input id="email" v-model="email" type="email" name="email" placeholder="your@email.com">
                        <span v-if="messages.email" class="inline-error">{{ messages.email }}</span>
                    </p>

                    <p>
                        <input
                            class="button"
                            type="submit"
                            :value="saving ? 'Updating…' : 'Update link'"
                            :disabled="saving || availability === 'taken'"
                        >
                    </p>
                </form>

                <p>
                    Your link has been loaded a total of
                    <strong>{{ link.totalHits.toLocaleString() }} times</strong>.
                </p>
            </template>
        </div>
    </section>
</template>
