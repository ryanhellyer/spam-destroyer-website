@extends('layouts.app')

@section('robots', 'noindex')
@section('body-class', 'admin-index')
@section('page-title', 'Admin Panel')
@section('page-tagline', 'Manage all redirect links')

@section('header-button')
    <form method="POST" action="{{ route('logout') }}" style="display:inline">
        @csrf
        <button type="submit" class="button">Logout</button>
    </form>
@endsection

@section('header-form')
@endsection

@section('content')
    <section class="primary">
        <div class="wrapper">
            <div class="table-wrapper">
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Slug</th>
                            <th>Destination</th>
                            <th>Admin Link</th>
                            <th class="hits-col">Hits</th>
                            <th class="hits-col">Hits/wk</th>
                            <th>Email</th>
                            <th>Created</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($mappings as $mapping)
                            <tr>
                                <td>{{ $mapping->id }}</td>
                                <td>
                                    <a href="{{ route('check', ['slug' => $mapping->slug]) }}" target="_blank" rel="noopener">
                                        /{{ $mapping->slug }}
                                    </a>
                                </td>
                                <td class="url-col">
                                    <a href="{{ $mapping->url }}" target="_blank" rel="noopener noreferrer">
                                        {{ $mapping->url }}
                                    </a>
                                </td>
                                <td class="magic-col">
                                    @if ($mapping->admin_hash)
                                    <a href="{{ route('admin.show', ['hash' => $mapping->admin_hash]) }}">
                                        /admin/{{ \Illuminate\Support\Str::limit($mapping->admin_hash, 10, '…') }}
                                    </a>
                                    @else
                                    —
                                    @endif
                                </td>
                                <td class="hits-col">{{ number_format($mapping->total_hits) }}</td>
                                <td class="hits-col">{{ $mapping->hits_per_week }}</td>
                                <td>{{ $mapping->email ?? '—' }}</td>
                                <td>{{ $mapping->created_at->format('Y-m-d H:i') }}</td>
                                <td>
                                    <form method="POST" action="{{ route('admin.destroy', ['hash' => $mapping->admin_hash]) }}" onsubmit="return confirm('Delete this link?')">
                                        @csrf
                                        @method('DELETE')
                                        <button type="submit" class="button delete-button">Delete</button>
                                    </form>
                                </td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="8" class="empty-row">No redirects yet.</td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </div>
    </section>
@endsection
