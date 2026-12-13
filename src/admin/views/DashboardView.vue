<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { copyText } from '../../shared/clipboard.ts';
import type { Link } from '../../shared/types.ts';
import { useLinksStore } from '../stores/links.ts';

const links = useLinksStore();

const search = ref('');
const sortKey = ref<'id' | 'slug' | 'totalHits' | 'hitsPerWeek' | 'createdAt'>('id');
const sortDir = ref<'asc' | 'desc'>('desc');
const copied = ref<string | null>(null);
const deleting = ref<string | null>(null);

onMounted(() => {
    void links.load();
});

const cell = (link: Link): string | number => {

    switch (sortKey.value) {
        case 'slug': return link.slug.toLowerCase();
        case 'totalHits': return link.totalHits;
        case 'hitsPerWeek': return link.hitsPerWeek;
        case 'createdAt': return link.createdAt ?? '';
        default: return link.id;
    }
};

const visible = computed(() => {

    const term = search.value.trim().toLowerCase();
    const filtered = links.links.filter((link) =>
        !term || [link.slug, link.url, link.email ?? ''].some((value) => value.toLowerCase().includes(term))
    );

    return [...filtered].sort((left, right) => {

        const a = cell(left);
        const b = cell(right);
        const order = typeof a === 'number' && typeof b === 'number'
            ? a - b
            : String(a).localeCompare(String(b));

        return sortDir.value === 'asc' ? order : -order;
    });
});

function sortBy(key: typeof sortKey.value): void {

    if (sortKey.value === key) {
        sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc';

        return;
    }

    sortKey.value = key;
    sortDir.value = key === 'slug' ? 'asc' : 'desc';
}

const adminUrl = (link: Link): string => `${window.location.origin}/admin/${link.adminHash}`;

const formatDate = (value: string | null): string => {

    if (!value) {
        return '—';
    }

    const date = new Date(value);
    const pad = (part: number): string => String(part).padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

async function copy(value: string, id: string): Promise<void> {

    if (!(await copyText(value))) {
        return;
    }

    copied.value = id;
    window.setTimeout(() => {
        if (copied.value === id) {
            copied.value = null;
        }
    }, 1200);
}

async function destroy(link: Link): Promise<void> {

    if (!window.confirm('Delete this link?')) {
        return;
    }

    deleting.value = link.adminHash;

    try {
        await links.remove(link.adminHash);
    } finally {
        deleting.value = null;
    }
}
</script>

<template>
    <section class="primary">
        <div class="wrapper">
            <p v-if="links.error" class="inline-error" role="alert">{{ links.error }}</p>

            <div class="toolbar">
                <input
                    v-model="search"
                    type="search"
                    placeholder="Search slug, destination or email"
                    aria-label="Search links"
                >
                <button type="button" class="button" :disabled="links.loading" @click="links.load()">
                    {{ links.loading ? 'Loading…' : 'Refresh' }}
                </button>
                <span class="count">{{ visible.length }} of {{ links.links.length }}</span>
            </div>

            <div class="table-wrapper">
                <table>
                    <thead>
                        <tr>
                            <th><button type="button" @click="sortBy('id')">ID</button></th>
                            <th><button type="button" @click="sortBy('slug')">Slug</button></th>
                            <th>Destination</th>
                            <th>Admin Link</th>
                            <th class="hits-col"><button type="button" @click="sortBy('totalHits')">Hits</button></th>
                            <th class="hits-col"><button type="button" @click="sortBy('hitsPerWeek')">Hits/wk</button></th>
                            <th>Email</th>
                            <th><button type="button" @click="sortBy('createdAt')">Created</button></th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="link in visible" :key="link.id">
                            <td>{{ link.id }}</td>
                            <td>
                                <a :href="`/check/${link.slug}`" target="_blank" rel="noopener">/{{ link.slug }}</a>
                            </td>
                            <td class="url-col">
                                <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.url }}</a>
                            </td>
                            <td class="magic-col">
                                <RouterLink :to="{ name: 'edit', params: { hash: link.adminHash } }">
                                    /admin/{{ link.adminHash.slice(0, 10) }}…
                                </RouterLink>
                                <button type="button" class="copy-link" @click="copy(adminUrl(link), link.adminHash)">
                                    {{ copied === link.adminHash ? 'Copied' : 'Copy' }}
                                </button>
                            </td>
                            <td class="hits-col">{{ link.totalHits.toLocaleString() }}</td>
                            <td class="hits-col">{{ link.hitsPerWeek }}</td>
                            <td>{{ link.email ?? '—' }}</td>
                            <td>{{ formatDate(link.createdAt) }}</td>
                            <td>
                                <button
                                    type="button"
                                    class="button delete-button"
                                    :disabled="deleting === link.adminHash"
                                    @click="destroy(link)"
                                >
                                    Delete
                                </button>
                            </td>
                        </tr>
                        <tr v-if="!visible.length">
                            <td colspan="9" class="empty-row">
                                {{ links.loading ? 'Loading…' : 'No redirects yet.' }}
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    </section>
</template>
