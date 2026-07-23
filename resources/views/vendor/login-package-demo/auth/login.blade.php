@extends('layouts.app')

@section('robots', 'noindex')
@section('body-class', 'login')
@section('page-title', 'Admin Login')
@section('page-tagline', 'Sign in to manage redirects')

@section('header-form')
@endsection

@section('content')
    <section class="primary">
        <div class="wrapper" style="max-width:500px">
            <form method="POST" action="{{ route('login') }}" class="wide">
                @csrf
                <p>
                    <label for="email">Email</label>
                    <input id="email" type="email" name="email" value="{{ old('email') }}" required autofocus>
                    @error('email')
                        <span class="inline-error">{{ $message }}</span>
                    @enderror
                </p>
                <p>
                    <label for="password">Password</label>
                    <input id="password" type="password" name="password" required>
                    @error('password')
                        <span class="inline-error">{{ $message }}</span>
                    @enderror
                </p>
                <p>
                    <input class="button" type="submit" value="Login">
                </p>
            </form>
        </div>
    </section>
@endsection
