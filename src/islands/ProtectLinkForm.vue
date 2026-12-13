<script setup lang="ts">
import { ref } from 'vue';

const to = ref('');
const errors = ref<string[]>([]);
const submitting = ref(false);

interface CreateResponse {
    adminUrl?: string;
    messages?: Record<string, string>;
}

async function submit(): Promise<void> {

    errors.value = [];
    submitting.value = true;

    try {
        const response = await fetch('/', {
            method: 'POST',
            headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ to: to.value })
        });

        const body = await response.json().catch(() => ({})) as CreateResponse;

        if (response.ok && body.adminUrl) {
            window.location.assign(`${body.adminUrl}?created=1`);
            return;
        }

        if (response.status === 429) {
            errors.value = ['Too many requests. Please wait a minute and try again.'];
            return;
        }

        const messages = Object.values(body.messages ?? {});

        errors.value = messages.length > 0
            ? messages
            : ['Could not protect that link. Please try again.'];
    } catch {
        errors.value = ['Network error. Please try again.'];
    } finally {
        submitting.value = false;
    }
}
</script>

<template>
    <div v-if="errors.length" class="inline-error" role="alert">
        <p v-for="error in errors" :key="error">{{ error }}</p>
    </div>

    <form method="POST" action="/" @submit.prevent="submit">
        <label for="to" style="display:none;">Link to protect</label>
        <input
            type="url"
            name="to"
            id="to"
            v-model="to"
            placeholder="https://discord.gg/example"
            required
        />
        <input class="button" type="submit" value="Protect link" :disabled="submitting" />
    </form>
</template>
